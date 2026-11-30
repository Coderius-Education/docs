import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Een doorloop als leerling van de hoofdstukken 3 tot en met 6 (november
// 2026) vond code die niet deed wat de tekst beloofde, uitleg die pas later
// kwam en opdrachten die het voorbeeld herhaalden. Elke test hieronder pint
// één van die bevindingen vast, zodat hij niet terugkomt.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const lees = (pad: string) => readFileSync(join(DOCS, pad), 'utf8');

const HOOFDSTUKKEN: Record<string, string[]> = {
  acties: ['acties.mdx', 'functies_methodes.mdx', 'random.mdx', 'meer_acties.mdx'],
  gebeurtenissen: [
    'toetsenbord.mdx',
    'vormen.mdx',
    'muis.mdx',
    'controllers.mdx',
    'score_bijhouden.md',
  ],
  tijd: ['1_bal.mdx', '2_async.mdx', '3_animaties.mdx'],
  database: ['basis.md', 'highscore.md', 'settings.md', 'zelf_doen.md'],
};
const LESSEN = Object.entries(HOOFDSTUKKEN).flatMap(([map, namen]) =>
  namen.map((naam) => `${map}/${naam}`),
);

/** De code van elk codeblok en elke speeltuin in een tekst. */
function codeVan(tekst: string): string[] {
  const blokken = [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const velden = [...tekst.matchAll(/code=\{`([\s\S]*?)`\}/g)].map((m) => m[1]);
  return [...blokken, ...velden];
}

/**
 * Elk scherm bij benadering: van een `##` of `###` tot de volgende. Een
 * opdracht in twee stappen telt als één geheel: de uitleg staat in De
 * opdracht, het veld met tip en oplossing in Aan de slag erna.
 */
function schermen(tekst: string): { kop: string; tekst: string }[] {
  const zonderCode = tekst.replace(/```[\s\S]*?```/g, (m) => m.replace(/^#/gm, ' '));
  const koppen = [...zonderCode.matchAll(/^#{2,3} (.*)$/gm)].filter(
    (k) => k[1].trim() !== 'Aan de slag',
  );
  return koppen.map((k, i) => ({
    kop: k[1].trim(),
    tekst: tekst.slice(k.index, koppen[i + 1]?.index ?? tekst.length),
  }));
}

/** Het stuk van een tekst vanaf een kop tot de volgende kop van hetzelfde of een hoger niveau. */
function sectie(tekst: string, kop: string): string {
  const start = tekst.indexOf(kop);
  expect(start, `kop ${kop}`).toBeGreaterThan(-1);
  const niveau = kop.match(/^#+/)?.[0].length ?? 2;
  const rest = tekst.slice(start + kop.length);
  const volgende = rest.search(new RegExp(`^#{1,${niveau}} `, 'm'));
  return volgende < 0 ? rest : rest.slice(0, volgende);
}

describe('doorloop hoofdstuk 3 tot en met 6', () => {
  it('elke controller-callback heeft de parameters die play meegeeft', () => {
    // 4.4 Reageren op een knop had `def knop_ingedrukt():`; play geeft het
    // nummer van de knop mee, en dan stopt het programma bij de eerste knop
    // met een ValueError. De cheatsheet had dezelfde fout bij
    // when_button_pressed en when_button_released (io/controllers.py: elke
    // knop-callback krijgt `button`, elke as-callback `axis` en `value`).
    const fout: string[] = [];
    for (const pad of ['gebeurtenissen/controllers.mdx', 'cheatsheet.md']) {
      for (const code of codeVan(lees(pad))) {
        for (const m of code.matchAll(
          /@play\.controllers\.(\w+)\([^)]*\)\s*\n\s*(?:async )?def \w+\(([^)]*)\)/g,
        )) {
          const params = m[2].split(',').filter((p) => p.trim());
          const nodig = m[1].includes('axis') ? 2 : 1;
          if (params.length !== nodig) fout.push(`${pad}: ${m[1]}(${m[2]})`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('geen tekst die vlak vóór play.stop_program() verandert', () => {
    // 3.4.c en 4.5.b zetten een nieuwe tekst en stopten dan meteen: play
    // tekent het scherm daarna niet meer, dus "Je hebt gewonnen." kwam nooit
    // in beeld. Tussen de tekst en het stoppen hoort een await, of het stoppen
    // gebeurt bij een volgende toets.
    const fout: string[] = [];
    for (const pad of LESSEN) {
      for (const code of codeVan(lees(pad))) {
        const regels = code.split('\n');
        regels.forEach((regel, i) => {
          if (!regel.includes('play.stop_program()')) return;
          for (let j = i - 1; j >= 0; j--) {
            const eerder = regels[j];
            if (/^\s*(async )?def /.test(eerder) || /\bawait\b/.test(eerder)) break;
            if (/\.words\s*=/.test(eerder)) {
              fout.push(`${pad}: ${eerder.trim()}`);
              break;
            }
          }
        });
      }
    }
    expect(fout).toEqual([]);
  });

  it('6.4 leest een eigen bestand met een default, en toont de teller bij de start', () => {
    // De voorzet las database.json, dat de database van play in de lessen
    // ervoor al had gemaakt, en viel dan om met een KeyError op
    // 'aantal kliks'. Na een herstart stond er bovendien 0 tot de eerste
    // spatie.
    const code = codeVan(lees('database/zelf_doen.md')).join('\n');
    expect(code).not.toMatch(/['"]database\.json['"]/);
    expect(code).not.toMatch(/\[['"]aantal kliks['"]\]\s*\+=/);
    expect(code).toMatch(/\.get\('spaties', 0\)/);
    expect(code).toMatch(/new_text\(\s*str\(mijn_db\.get\(/);
  });

  it('6.4 gebruikt alleen API die al uitgelegd is, met namen die zeggen wat ze zijn', () => {
    // when_program_starts kwam nergens eerder voor, en de tekst heette
    // `daarweeronder`.
    const tekst = lees('database/zelf_doen.md');
    expect(tekst).not.toMatch(/when_program_starts|daarweeronder|Aantal kliks|Durf je het aan/);
  });

  it('een bal in 4.2 rijdt snel genoeg om binnen een paar seconden iets te zien', () => {
    // Met x_speed=15 duurde het 25 seconden voor de bal een muur raakte.
    const fout = codeVan(lees('gebeurtenissen/vormen.mdx')).flatMap((code) =>
      [...code.matchAll(/[xy]_speed=(\d+)/g)].filter((m) => Number(m[1]) < 50).map((m) => m[0]),
    );
    expect(fout).toEqual([]);
  });

  it('4.2 zegt dat when_touching elk frame afgaat, en niet één keer', () => {
    // Gemeten gaat een @bal.when_touching-functie elk frame af zolang de
    // vormen elkaar raken (43 keer in één doorgang); 4.2 zei "één keer".
    const tekst = lees('gebeurtenissen/vormen.mdx');
    expect(tekst).toMatch(/`when_touching` gaat elk frame af zolang/);
    expect(tekst).not.toMatch(/Net zoals `@bal\.when_touching\(batje\)`/);
    expect(tekst).not.toMatch(/één keer afgaan als de specifieke gebeurtenis/);
  });

  it('hoofdstuk 3 legt when_key_pressed uit op elk scherm dat hem gebruikt', () => {
    // De toetsen komen pas in 4.1, maar 3.3.a, 3.4.b tot en met 3.4.e, Het
    // spel stoppen en Een vorm verbergen gebruikten ze zonder een woord.
    const fout: string[] = [];
    for (const naam of HOOFDSTUKKEN.acties) {
      for (const s of schermen(lees(`acties/${naam}`))) {
        if (!s.tekst.includes('when_key_pressed')) continue;
        if (!s.tekst.includes('](site:play/docs/gebeurtenissen/toetsenbord)'))
          fout.push(`${naam} | ${s.kop}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('wie global gebruikt vóór 4.5, krijgt een zin uitleg en een link naar 4.5', () => {
    // 3.4.c, 3.4.e, 4.2.b en 4.3.c gebruikten global; 3.4.c zonder te zeggen
    // dat een vergeten global een UnboundLocalError geeft.
    const fout: string[] = [];
    for (const pad of [
      'acties/meer_acties.mdx',
      'gebeurtenissen/vormen.mdx',
      'gebeurtenissen/muis.mdx',
    ]) {
      for (const s of schermen(lees(pad))) {
        if (!/^\s+global \w/m.test(s.tekst)) continue;
        const proza = s.tekst.replace(/```[\s\S]*?```/g, '').replace(/code=\{`[\s\S]*?`\}/g, '');
        if (
          !proza.includes('](site:play/docs/gebeurtenissen/score_bijhouden)') ||
          !/`global/.test(proza)
        )
          fout.push(`${pad} | ${s.kop}`);
      }
    }
    expect(fout).toEqual([]);
    expect(sectie(lees('acties/meer_acties.mdx'), '## Opdracht 3.4.c')).toMatch(
      /UnboundLocalError/,
    );
  });

  it('3.4.e noemt lijsten als voorkennis', () => {
    const opdracht = sectie(lees('acties/meer_acties.mdx'), '## Opdracht 3.4.e');
    expect(opdracht).toMatch(/to: '\/docs\/data\/10a-lijsten-basis'/);
  });

  it('4.3 legt repeat_forever uit, en 5.3 wijst ernaar terug', () => {
    // repeat_forever stond in 4.3 zonder uitleg, en 5.3 deed alsof hij nieuw was.
    const eerste = sectie(lees('gebeurtenissen/muis.mdx'), '## Muispositie opvragen');
    expect(eerste).toMatch(/`@play\.repeat_forever` laat play de functie eronder elk frame/);
    const animaties = lees('tijd/3_animaties.mdx');
    expect(animaties).toMatch(
      /ken je uit \[4\.3 De muis gebruiken\]\(site:play\/docs\/gebeurtenissen\/muis\)/,
    );
  });

  it('nieuwe API komt niet zonder uitleg', () => {
    // when_key_released in 4.5 (met een functie die spatie_ingedrukt heette),
    // en cirkel.alive() in 3.4.
    expect(lees('gebeurtenissen/score_bijhouden.md')).not.toMatch(/when_key_released/);
    const verwijderen = sectie(lees('acties/meer_acties.mdx'), '### Een vorm verwijderen');
    expect(verwijderen.replace(/code=\{`[\s\S]*?`\}/g, '')).toMatch(/Met `alive\(\)`/);
  });

  it('5.2 citeert de foutmelding en de waarschuwing zoals Python 3.13 en play ze geven', () => {
    // Python 3.13 zegt "'await' outside async function", en play.timer zonder
    // await geeft wel iets: een WARNING "Looks like you forgot "await" …".
    const tekst = lees('tijd/2_async.mdx');
    expect(tekst).toMatch(/SyntaxError: 'await' outside async function/);
    expect(tekst).toMatch(/Looks like you forgot "await" before play\.timer\(\)/);
    expect(tekst).not.toMatch(/Dit geeft geen foutmelding/);
  });

  it('4.5 zegt wat er zonder global echt gebeurt', () => {
    // "Als het goed is verandert er niets" klopte niet: de eerste spatie
    // stopt het programma met een traceback die eindigt op de UnboundLocalError.
    const tekst = lees('gebeurtenissen/score_bijhouden.md');
    expect(tekst).not.toMatch(/verandert er \*\*niets\*\*/);
    expect(sectie(tekst, '### De foutmelding')).toMatch(/laatste regel is de melding/i);
    expect(tekst).toMatch(
      /SyntaxError: invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?/,
    );
  });

  it('4.5 brengt if als herhaling, niet als iets nieuws', () => {
    const tekst = sectie(lees('gebeurtenissen/score_bijhouden.md'), '## Handige Python-kennis');
    expect(tekst).toMatch(/Een `if` schreef je al in 4\.1/);
  });

  it('3.2.a telt de aanroepen die er staan, met alleen wat de leerling al kent', () => {
    // De opdracht zei "vier" bij zes aanroepen, met hide() en random_number
    // die pas in 3.3 en 3.4 komen.
    const opdracht = sectie(lees('acties/functies_methodes.mdx'), '## Opdracht 3.2.a');
    const programma = opdracht.match(/```python\n([\s\S]*?)```/)?.[1] ?? '';
    const aanroepen = programma.match(/\w+\(/g) ?? [];
    expect(opdracht).toMatch(/\*\*vier\*\*/);
    expect(aanroepen.length).toBe(4);
    expect(programma).not.toMatch(/hide|random_number/);
  });

  it('6.1.c laat zien waar set_data hoort', () => {
    const opdracht = sectie(lees('database/basis.md'), '## Opdracht 6.1.c');
    const oplossing = opdracht.slice(opdracht.indexOf('voor de oplossing'));
    const set = oplossing.indexOf("set_data('level', 5)");
    expect(set).toBeGreaterThan(-1);
    expect(set).toBeLessThan(oplossing.indexOf("get_data('level', 1)", set - 200));
    expect(oplossing).toMatch(/ná `get_data`/);
  });

  it('6.1 en 6.4 zeggen waar het bestand komt, in Thonny en in VS Code', () => {
    for (const pad of ['database/basis.md', 'database/zelf_doen.md']) {
      expect(lees(pad), pad).toMatch(/In VS Code/);
    }
  });

  it('een opdracht herhaalt niet het voorbeeld ervoor', () => {
    // 3.4.d had als oplossing de code van Een vorm verbergen, 6.3 begon met
    // een leeg tabblad dat net zo heette als opdracht 6.1.b, en het antwoord
    // op Omhoog en omlaag in 4.1.a was "Als het goed is, gaat de rechthoek
    // omhoog."
    const acties = lees('acties/meer_acties.mdx');
    const voorbeeld = sectie(acties, '### Een vorm verbergen').match(/code=\{`([\s\S]*?)`\}/)?.[1];
    expect(sectie(acties, '### Opdracht 3.4.d')).not.toContain(voorbeeld);
    expect(lees('database/settings.md')).not.toMatch(/^## Meerdere gegevens opslaan/m);
    expect(lees('gebeurtenissen/toetsenbord.mdx')).not.toMatch(
      /Als het goed is, gaat de rechthoek omhoog/,
    );
    expect(sectie(lees('tijd/1_bal.mdx'), '### Opdracht 5.1.a')).toMatch(/time\.sleep\(3\)/);
  });

  it('4.1.a heeft per deelvraag een eigen stap met speeltuin, tip en oplossing', () => {
    // Naar rechts en naar links stonden in één stap, de tweede zonder tip en
    // met een tweede speeltuin onder het veld.
    const opdracht = sectie(lees('gebeurtenissen/toetsenbord.mdx'), '## Opdracht 4.1.a');
    for (const stap of ['### Naar rechts', '### Naar links']) {
      const tekst = sectie(opdracht, stap);
      expect(tekst.match(/Klik hier voor een tip\./g)?.length, stap).toBe(1);
      expect(tekst.match(/Klik hier voor de oplossing\./g)?.length, stap).toBe(1);
    }
  });

  it('5.2 telt de verschillen met 5.1 goed', () => {
    // Er stond "twee veranderingen", terwijl ook import time weg was en de
    // snelheid anders.
    const tekst = lees('tijd/2_async.mdx');
    expect(tekst).not.toMatch(/twee veranderingen/);
    expect(tekst).toMatch(/`import time` is weg/);
    const snelheden = (pad: string) =>
      [...lees(pad).matchAll(/x_speed\s*=\s*(\d+)/g)].map((m) => m[1]).sort();
    expect(new Set(snelheden('tijd/2_async.mdx'))).toEqual(new Set(snelheden('tijd/1_bal.mdx')));
  });

  it('kleine wringers uit de doorloop blijven weg', () => {
    const alles = LESSEN.map(lees).join('\n');
    // De H1 van 4.1 heet Gebeurtenissen; de links noemden "4.1 Toetsenbord".
    expect(alles).not.toMatch(/\[4\.1 Toetsenbord\]/);
    // De knop heet Speel in browser.
    expect(alles).not.toMatch(/▶ Speel\b/);
    // new_box is standaard 100 bij 200: geen vierkant.
    expect(sectie(lees('tijd/2_async.mdx'), '## Opdracht 5.2.a')).toMatch(/width=100, height=100/);
    expect(lees('database/basis.md')).not.toMatch(/De drie stappen|\*easy\*|\*medium\*/);
    expect(lees('database/highscore.md')).not.toMatch(/Een simpele high score|best score/);
    expect(codeVan(lees('tijd/1_bal.mdx')).join()).not.toMatch(/x_speed=10\b/);
    expect(lees('gebeurtenissen/muis.mdx')).not.toMatch(/def teken\(|05c-and-or-elif/);
    const klikken = sectie(lees('gebeurtenissen/toetsenbord.mdx'), '## Opdracht 4.1.c');
    expect(klikken).not.toMatch(/SCHRIJF HIER/);
    expect(klikken).toMatch(/\*\*Gebeurtenis bij een vorm\*\*/);
    // Een codeblok zonder taal wordt niet gecontroleerd.
    expect(lees('tijd/3_animaties.mdx')).not.toMatch(/```\nawait/);
    // De vooruitblik op clone en hide stond op het scherm van remove.
    expect(sectie(lees('acties/meer_acties.mdx'), '### Een vorm verwijderen')).not.toMatch(
      /Waar kom je dit later weer tegen/,
    );
    expect(lees('acties/functies_methodes.mdx')).not.toMatch(/Happy birthday/);
    expect(lees('database/settings.md')).toMatch(/'normaal'/);
  });

  it('5.3.a wisselt van animatie binnen een korte ronde', () => {
    // De kleur-animatie duurde 2,5 seconden; pas daarna keek de functie of
    // je op een pijltje had gedrukt.
    const opdracht = sectie(lees('tijd/3_animaties.mdx'), '## Opdracht 5.3.a');
    const oplossing = opdracht.match(/async def animeer\(\):([\s\S]*?)`\}/)?.[1] ?? '';
    for (const tak of oplossing.split(/\n\s+if animatie == /).slice(1)) {
      const wachten = [...tak.matchAll(/seconds=([\d.]+)/g)].reduce((s, m) => s + Number(m[1]), 0);
      expect(wachten).toBeLessThanOrEqual(0.6);
    }
  });
});
