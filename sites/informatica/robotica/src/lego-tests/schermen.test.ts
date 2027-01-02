import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { leesCursus } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort, en wat een doorloop als leerling vond. De cursus
// heeft vier ingangen: de naslag en RoboCup in docs/, de Lego-auto en de
// Golfbot. De regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { map: SITE, lessen, delen } = leesCursus('robotica');
// Ook de delen (`_delen/…`) die een pagina importeert.
const alle = [...lessen, ...delen];
const bron = (pad: string) => readFileSync(join(SITE, pad), 'utf8');

describe('wat een leerling moet zien of doen, is niet weggeklapt', () => {
  it('de uitleg van een voorspelvraag vraagt de leerling niets te doen', () => {
    // De uitleg verschijnt pas bij het goede antwoord. "Klik op Upload naar
    // robot" stond er bij de servo van de Golfbot in: wie het antwoord niet
    // raadde, zag de stap niet.
    const fout: string[] = [];
    for (const les of alle) {
      for (const m of les.bron.matchAll(/<Uitleg>([\s\S]*?)<\/Uitleg>/g)) {
        // Een antwoord in de gebiedende wijs ("Sluit A0 aan op …") mag: dat
        // herhaalt wat de leerling al deed. Een knop in de editor niet.
        if (/\b(Klik op|Upload naar|Druk op)\b/.test(m[1]))
          fout.push(`${les.naam}: ${m[1].trim().slice(0, 70)}`);
      }
    }
    expect(fout).toEqual([]);
  });
});

describe('elke kop op een pagina heeft een eigen adres', () => {
  // Een kop is ook een adres: een `###` is een stap met het id van zijn kop.
  // Docusaurus nummert dubbele koppen binnen één bestand, maar een deel is een
  // eigen bestand: `### Controlevraag` op de TOF-pagina en in het deel over
  // SDA en SCL gaven twee stappen met het id "controlevraag".
  const slug = (kop: string) =>
    kop
      .toLowerCase()
      .replace(/`/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-');
  const ids = (tekst: string) => {
    const gezien = new Map<string, number>();
    return [...tekst.matchAll(/^#{2,4} (.+?)(?: \\\{#([\w-]+)\})?$/gm)].map(([, kop, vast]) => {
      if (vast) return vast;
      const basis = slug(kop);
      const n = gezien.get(basis) ?? 0;
      gezien.set(basis, n + 1);
      return n ? `${basis}-${n}` : basis;
    });
  };

  it('ook met de koppen van de delen die de pagina importeert', () => {
    const fout: string[] = [];
    for (const les of lessen) {
      const delenVan = [...les.bron.matchAll(/from '@site\/(docs\/[^']*_delen\/[^']+)'/g)].map(
        ([, deel]) => bron(deel),
      );
      const alles = [les.bron, ...delenVan].flatMap(ids);
      const dubbel = [...new Set(alles.filter((id, i) => alles.indexOf(id) !== i))];
      if (dubbel.length) fout.push(`${les.naam}: ${dubbel.join(', ')}`);
    }
    expect(fout).toEqual([]);
  });

  it('de test ziet een dubbele kop in een deel', () => {
    // Zonder dit slaagt de test hierboven ook als hij niets leest.
    expect(ids('## Code\n\n### Uitleg\n\n### Uitleg\n')).toEqual(['code', 'uitleg', 'uitleg-1']);
    expect(ids('### Controlevraag \\{#i2c-controlevraag}\n')).toEqual(['i2c-controlevraag']);
    expect(lessen.some((les) => /_delen\//.test(les.bron))).toBe(true);
  });
});

describe('de docentenhandleiding', () => {
  it('gaat over de literatuur, en is verder kort', () => {
    // Wij gaan niet over hoe iemand lesgeeft (schrijfgids §15). De oude
    // handleiding had secties Didactische aanpak en Klassikaal gebruik, met
    // lesadvies; wat nodig is om het materiaal te gebruiken, staat in het
    // materiaal zelf. De handleiding laat zien waar de opbouw op steunt.
    const mdx = readFileSync(join(SITE, 'src/theme/MDXComponents.tsx'), 'utf8');
    expect(mdx).toMatch(/^\s+Werkvormen,$/m);
    const handleiding = readFileSync(join(SITE, 'src/pages/docenten.mdx'), 'utf8');
    expect(handleiding).toMatch(/^<Werkvormen \/>$/m);
    expect(handleiding).toContain('site:didactiek/');
    expect(handleiding.split('\n').length).toBeLessThanOrEqual(50);
    expect(handleiding).not.toMatch(/^## .*(Klassikaal|Didactische aanpak|Leerlijn)/m);
    // De nakijker en de leerdoelen blijven vindbaar.
    expect(handleiding).toContain('site:robotica/robot-checken');
    expect(handleiding).toContain('site:robotica/leerdoelen');
  });
});

describe('wat de tweede doorloop als leerling vond', () => {
  it('geen stap heeft een nummer in zijn kop: de knop nummert al', () => {
    // "Stap 1: kies de juiste interpreter" stond onder knop 2, want er stond
    // een stap Vooraf voor, en de tekst verwees dan naar "(Stap 1)". Op negen
    // pagina's, 23 schermen.
    const fout: string[] = [];
    for (const les of alle) {
      for (const m of les.bron.matchAll(/^###+ (Stap \d+\b.*)$/gm))
        fout.push(`${les.naam}: ${m[1]}`);
    }
    expect(fout).toEqual([]);
  });

  it('een zin vergelijkt je script met een script, niet met een tabblad', () => {
    // "Vergelijk je script letterlijk met het tabblad Je script" las dubbel:
    // het tabblad heet Je script, en je eigen script heet ook zo. Noem wat
    // erop staat: "met het script op het tabblad Je script".
    const fout: string[] = [];
    for (const les of alle) {
      for (const m of les.bron.matchAll(/[^\n.]*\bVergelijk\b[^\n.]*\bmet het tabblad\b[^\n.]*/g))
        fout.push(`${les.naam}: ${m[0].trim().slice(0, 80)}`);
    }
    expect(fout).toEqual([]);
  });

  it('in de Golfbot verwijst geen tekst naar een stap van de IR-sensor', () => {
    for (const pad of ['bal-slaan.md', 'hout.md', 'uitbreiding.md', 'ir-sensor.md'])
      expect(bron(`golfbot/${pad}`), pad).not.toMatch(
        /stap [12] van \[de IR-sensor\]|in stap [12]\b/,
      );
  });

  it('in de Golfbot zegt de naam van een tabblad of stap wat je er doet', () => {
    // De opdrachtgever (november 2026): "de namen van de stappen zijn niet
    // echt duidelijk". Zes stappen heetten De basis, twee tabbladen Keuze 1
    // en Keuze 2, en de IR-sensor had twee stappen Het programma. Een stap
    // heet naar zijn inhoud, en geen twee stappen in een les heten hetzelfde.
    const golfbot = lessen.filter((les) => les.naam.startsWith('golfbot/'));
    const vaag = golfbot.flatMap((les) =>
      les.schermen
        .filter((s) => /(^|› )De basis$|^Keuze \d/.test(s.naam) || /^Keuze \d/.test(s.tab))
        .map((s) => `${les.naam}: ${s.naam}`),
    );
    expect(vaag).toEqual([]);
    const dubbel = golfbot.flatMap((les) => {
      const stappen = les.schermen.map((s) => s.naam.split(' › ').at(-1) ?? s.naam);
      return stappen
        .filter((naam, i) => stappen.indexOf(naam) !== i)
        .map((naam) => `${les.naam}: ${naam}`);
    });
    expect(dubbel).toEqual([]);
  });

  it('in de Golfbot staat het programma op het scherm waar je het bouwt', () => {
    // Bij het opknippen in stappen kwam de uitleg "Sleep als … dan in herhaal
    // voor altijd" op een andere stap dan het plaatje van het programma: wie
    // in Easybloqs bouwde, zag niet wat hij bouwde, en "in het voorbeeld is
    // dat 300" wees naar het scherm erna (doorloop als leerling, november
    // 2026). Een kaart bij Er gaat iets mis telt niet: die gaat over een
    // programma dat de leerling al heeft.
    // "Sleep … in het Leaphy-blok", of de blokken die "op die plek" komen
    // (de slaanles: zonder "sleep" zag de eerste versie van deze test hem niet).
    const BOUWEN =
      /\bsleep\w*\b[^.]*\bin (het|herhaal|als)\b|blokken[^.]*op die plek|op die plek komen/i;
    const fout = lessen
      .filter((les) => les.naam.startsWith('golfbot/'))
      .flatMap((les) =>
        les.schermen
          .filter((s) => s.tab !== 'Er gaat iets mis')
          .filter((s) => s.blokken.some((b) => BOUWEN.test(b.tekst)))
          // Een <Blokken> telt in les-schermen.js als veld (ZICHTBAAR).
          .filter((s) => !s.blokken.some((b) => b.soort === 'veld'))
          .map((s) => `${les.naam}: ${s.naam}`),
      );
    expect(fout).toEqual([]);
  });

  it('in de Golfbot noemt een link naar een kop op dezelfde pagina die kop bij zijn naam', () => {
    // Na het hernoemen in tabbladen en stappen wees "(zie Hoe de servo de arm
    // laat draaien)" naar het tabblad Overbrenging. Het anker blijft voor
    // oude links; de tekst noemt wat de leerling in de rij ziet.
    const fout: string[] = [];
    for (const les of lessen.filter((l) => l.naam.startsWith('golfbot/'))) {
      const inhoud = bron(les.naam);
      for (const [, tekst, id] of inhoud.matchAll(/\[([^\]]+)\]\(#([\w-]+)\)/g)) {
        const kop = inhoud.match(new RegExp(`^#{2,4} (.+?) \\\\\\{#${id}\\}$`, 'm'))?.[1];
        if (!kop) continue;
        const gewoon = (s: string) => s.toLowerCase().replace(/^de /, '');
        if (gewoon(tekst) !== gewoon(kop.split(':')[0]))
          fout.push(`${les.naam}: ${tekst} → ${kop}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('het antwoord op een controlevraag noemt geen pin die de pagina nog niet noemde', () => {
    // Materiaal van de lijnsensor vroeg "op welke pinnen sluit je hem aan?"
    // voordat er één pin genoemd was, en het antwoord bij het scherm zei
    // "SDA (A4)", terwijl de cursus overal elders "SDA" schrijft. Een vraag
    // over wat op een eerdere stap stond, mag: daarom telt de hele pagina
    // tot aan de vraag, niet alleen het scherm.
    const PIN = /\b(A[0-7]|D\d{1,2}|SDA|SCL)\b/g;
    const fout: string[] = [];
    for (const les of alle) {
      const tekst = les.bron;
      const vraag =
        /\*\*Controlevraag:\*\*([^\n]*)\n+<details>\s*<summary>Antwoord<\/summary>([\s\S]*?)<\/details>/g;
      for (const m of tekst.matchAll(vraag)) {
        const ervoor = tekst.slice(0, m.index) + m[1];
        const nieuw = [...new Set([...m[2].matchAll(PIN)].map((p) => p[1]))].filter(
          (pin) => !ervoor.includes(pin),
        );
        if (nieuw.length) fout.push(`${les.naam}: ${nieuw.join(', ')}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('het lampje dat je in Deel 1 aanzet is oranje; het groene is het stroomlampje', () => {
    // Volgens de datasheet van de Nano RP2040 Connect is DL1 (groen) het
    // stroomlampje en DL2 (oranje) het lampje op pin 13. De les zei "het
    // groene lampje brandt", en dat brandde al voordat je iets deed.
    const les = bron('lego_auto/eerste_programma/deel1_lampje.md');
    const test = les.slice(les.indexOf('## Test het'), les.indexOf('## Voorspel'));
    expect(test).toMatch(/oranje lampje op het bord brandt/);
    expect(test).toMatch(/groene lampje brandde al/);
  });

  it('wie in de Lego-auto de TOF aansluit, leest op welke pin elke draad komt', () => {
    // Er stond alleen "steek de TOF in channel 0". Op channel 0 tot en met 3
    // staan de pinnen andersom dan op de TOF.
    const les = bron('lego_auto/afstand/uitlezen.md');
    const aansluiten = les.slice(les.indexOf('## Aansluiten'), les.indexOf('## Stap 1'));
    expect(aansluiten).toMatch(/pin met dezelfde naam/);
    expect(aansluiten).toMatch(/kruisen de draden/);
    expect(aansluiten).toContain('site:robotica/docs/onderdelen/tof#twee-met-mux');
    // Het anker bestaat.
    expect(bron('docs/onderdelen/tof.mdx')).toMatch(/^## .*\\\{#twee-met-mux\}$/m);
  });

  it('de tip bij Opdracht 10.4.a staat bij de opdracht, niet op een tabblad erna', () => {
    const les = bron('lego_auto/lijnvolgen/nu_jij.md');
    expect(les).not.toMatch(/^## Denk na$/m);
    const opdracht = les.slice(les.indexOf('## Opdracht 10.4.a'), les.indexOf('## Test het'));
    expect(opdracht).toMatch(/^### De opdracht$/m);
    expect(opdracht).toMatch(/^### Aan de slag$/m);
    // De vragen "voordat je typt" staan voor de code, de tip erna.
    expect(opdracht.indexOf('voordat je typt')).toBeLessThan(opdracht.indexOf('```python'));
    expect(opdracht.indexOf('<summary>Tip')).toBeGreaterThan(opdracht.indexOf('```python'));
  });

  it('de site is Nederlandstalig gebouwd', () => {
    // Met `defaultLocale: 'en'` stond er `lang="en"` op elke pagina, en onder
    // elke les "Previous" en "Next". createConfig zet nl; de site zet er
    // niets overheen.
    expect(bron('docusaurus.config.ts')).not.toMatch(/defaultLocale/);
  });
});
