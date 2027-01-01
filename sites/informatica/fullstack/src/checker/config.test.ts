import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inTrack, levelVoor } from '@coderius/checker/conceptLevel';
import { voorstelOnderdelen } from '@coderius/checker/levelSummary';
import { analyze } from '@coderius/checker/matchConcepts';
import type { CheckReport, ConceptMatch, ProjectFiles } from '@coderius/checker/types';
import { validateCheckerConfig } from '@coderius/checker/validateConfig';
import { leesLeerdoelen, moeilijkheidVoorstel } from '@coderius/shared/leerdoelen';
import { describe, expect, it } from 'vitest';
import leerdoelenJson from '../leerdoelen.json';
import { fullstackConfig } from './config';

/** De les van Fullstack zelf, ook als het leerdoel daarnaast naar een andere cursus wijst. */
function eigenLes(les: string | string[]): string {
  return (Array.isArray(les) ? les : [les]).find((l) => !l.startsWith('site:')) ?? '';
}

function files(entries: Record<string, string | null>): ProjectFiles {
  return Object.fromEntries(
    Object.entries(entries).map(([path, content]) => [
      path,
      {
        path,
        kind: fullstackConfig.classify(path),
        content,
        sizeBytes: content?.length ?? 0,
        tooLarge: false,
      },
    ]),
  );
}

// Concepten uit de leerdoelen en die onder Ook gebruikt, samen.
const alle = (report: CheckReport): ConceptMatch[] => [...report.concepts, ...(report.extra ?? [])];
const perId = (report: CheckReport) => new Map(alle(report).map((c) => [c.id, c.used]));

const FIXTURES = fileURLToPath(new URL('./__fixtures__', import.meta.url));

// Leest een voorbeeldproject van schijf, net als de helper in web. Zelfde
// afspraak: assereer op benoemde concept-id's en nooit op totalen, zodat een
// nieuwe les deze tests alleen breekt als hij precies deze concepten raakt.
function leesFixture(naam: string, map = FIXTURES): ProjectFiles {
  const wortel = join(map, naam);
  const files: ProjectFiles = {};

  const loop = (map: string): void => {
    for (const item of readdirSync(map)) {
      const volledig = join(map, item);
      if (statSync(volledig).isDirectory()) {
        loop(volledig);
        continue;
      }
      const path = relative(wortel, volledig).split('\\').join('/');
      const content = readFileSync(volledig, 'utf8');
      files[path] = {
        path,
        kind: fullstackConfig.classify(path),
        content,
        sizeBytes: content.length,
        tooLarge: false,
      };
    }
  };

  loop(wortel);
  return files;
}

function verwacht(naam: string, gebruikt: string[], ongebruikt: string[]): void {
  const gevonden = perId(analyze(leesFixture(naam), fullstackConfig));

  for (const id of [...gebruikt, ...ongebruikt]) {
    expect(gevonden.has(id), `concept '${id}' bestaat niet in fullstackConfig`).toBe(true);
  }
  expect(gebruikt.filter((id) => !gevonden.get(id))).toEqual([]);
  expect(ongebruikt.filter((id) => gevonden.get(id))).toEqual([]);
}

describe('fullstackConfig — voorbeeldprojecten scoren', () => {
  it('een project met alleen een endpoint levert alleen de basis op', () => {
    verwacht(
      'minimaal',
      ['fastapi-app', 'fastapi-get', 'struct-main'],
      [
        'fastapi-routes',
        'db-write',
        'db-lezen',
        'fastapi-post',
        'fastapi-templates',
        'fastapi-redirect',
        'fastapi-httpexception',
        'db-sqlitedict',
        'struct-static',
        'struct-templates',
        'html-basis',
        'js-bestand-koppelen',
      ],
    );
  });

  it('een compleet gastenboek herkent wat er echt in staat', () => {
    verwacht(
      'compleet',
      [
        'fastapi-app',
        'fastapi-get',
        'fastapi-routes',
        'fastapi-post',
        'fastapi-path-param',
        'fastapi-static',
        'fastapi-fileresponse',
        'fastapi-form',
        'fastapi-templates',
        'fastapi-request',
        'fastapi-redirect',
        'fastapi-httpexception',
        'html-basis',
        'html-css-link',
        'html-img',
        'html-link',
        'html-form',
        'html-jinja-var',
        'html-jinja-loop',
        'if-else',
        'js-bestand-koppelen',
        'db-sqlitedict',
        'db-write',
        'db-lezen',
        'db-formulier',
        'db-dictionary',
        'db-commit',
        'db-get',
        'db-items',
        'struct-main',
        'struct-static',
        'struct-templates',
      ],
      // Even belangrijk: de nakijker vinkt niet zomaar alles aan. Deze fixture
      // gebruikt geen HTMLResponse, verwijdert niets en onthoudt de bezoeker
      // niet, dus die blijven uit.
      // De fixture is van vóór het htmx-blok en doet niets zonder herladen,
      // en van vóór de accounts.
      [
        'db-aanpassen',
        'account-registreren',
        'account-inloggen',
        'account-wachtwoord',
        'fastapi-html-response',
        'db-del',
        'fastapi-cookie',
        'fastapi-sessie',
        'fastapi-delete',
        'html-jinja-include',
        'htmx-koppelen',
        'htmx-verzoek',
      ],
    );
  });

  it('leest de fixture zoals de checker een upload ziet', () => {
    const files = leesFixture('compleet');
    // Als classify of textKinds wijzigt, valt het hier meteen op.
    expect(files['main.py'].kind).toBe('py');
    expect(files['static/js/app.js'].kind).toBe('js');
    expect(files['static/css/style.css'].kind).toBe('css');
    expect(files['templates/berichten.html'].kind).toBe('html');
  });
});

describe('fullstackConfig', () => {
  it('bevat geen fouten die stil verkeerd zouden scoren', () => {
    expect(validateCheckerConfig(fullstackConfig)).toEqual([]);
  });

  it('herkent de mappenstructuur aan de paden', () => {
    // Fullstack en godot zijn de enige sites met pad-detectie; zonder deze test
    // is dat hele codepad in analyze() ongedekt.
    const report = analyze(
      files({
        'main.py': 'from fastapi import FastAPI',
        'static/style.css': 'body { color: red; }',
        'templates/index.html': '<h1>Hoi</h1>',
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('struct-main')).toBe(true);
    expect(gevonden.get('struct-static')).toBe(true);
    expect(gevonden.get('struct-templates')).toBe(true);
  });

  it('vindt de mappen niet als ze er niet zijn', () => {
    const report = analyze(files({ 'app.py': 'print("hoi")' }), fullstackConfig);
    const gevonden = perId(report);

    expect(gevonden.get('struct-main')).toBe(false);
    expect(gevonden.get('struct-static')).toBe(false);
    expect(gevonden.get('struct-templates')).toBe(false);
  });

  // De lessen 13-15 (lijst tonen, redirect, detailpagina + 404) leveren code op
  // die hiervoor nergens in de cursus voorkwam. Zonder deze test zou de
  // nakijker een project dat die lessen wél heeft gedaan niet van een project
  // zonder onderscheiden.
  it('herkent doorsturen, path-parameters en 404', () => {
    const report = analyze(
      files({
        'main.py': [
          'from fastapi import FastAPI, HTTPException',
          'from fastapi.responses import RedirectResponse',
          '@app.post("/gastenboek")',
          'async def opslaan():',
          '    return RedirectResponse(url="/berichten", status_code=303)',
          '@app.get("/bericht/{sleutel}")',
          'async def detail(sleutel: str):',
          '    raise HTTPException(status_code=404, detail="Bestaat niet")',
        ].join('\n'),
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-redirect')).toBe(true);
    expect(gevonden.get('fastapi-httpexception')).toBe(true);
    expect(gevonden.get('fastapi-path-param')).toBe(true);
  });

  // De twee concepten die niet in de fixtures voorkomen; zonder deze test zou
  // een kapotte regex voor precies deze twee stil de hele suite groen laten.
  it('herkent HTMLResponse en verwijderen uit de database', () => {
    const report = analyze(
      files({
        'main.py': [
          'from fastapi.responses import HTMLResponse',
          '@app.get("/pagina", response_class=HTMLResponse)',
          'async def pagina():',
          '    return "<h1>Hallo</h1>"',
          'async def verwijderen(sleutel: str = Form(...)):',
          '    with SqliteDict("gastenboek.db") as db:',
          '        del db[sleutel]',
        ].join('\n'),
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-html-response')).toBe(true);
    expect(gevonden.get('db-del')).toBe(true);
  });

  it('herkent een cookie en een sessie in de code van de les', () => {
    const report = analyze(
      files({
        'main.py': [
          'import secrets',
          'from fastapi import Cookie',
          'async def form(sessie_id: str = Cookie(default="")):',
          '    if not sessie_id:',
          '        sessie_id = secrets.token_hex(16)',
          '    antwoord.set_cookie(key="sessie_id", value=sessie_id)',
        ].join('\n'),
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-cookie')).toBe(true);
    expect(gevonden.get('fastapi-sessie')).toBe(true);
  });

  it('ziet een gewone variabelenaam niet aan voor een cookie of sessie', () => {
    const report = analyze(
      files({ 'main.py': 'cookies = 3\nsessie = "x"\nprint(cookies, sessie)' }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-cookie')).toBe(false);
    expect(gevonden.get('fastapi-sessie')).toBe(false);
  });

  it('ziet een route zonder accolades niet aan voor een path-parameter', () => {
    const report = analyze(
      files({ 'main.py': '@app.get("/berichten")\nasync def berichten():\n    return []' }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-path-param')).toBe(false);
    expect(gevonden.get('fastapi-redirect')).toBe(false);
    expect(gevonden.get('fastapi-httpexception')).toBe(false);
  });

  // Voor de JS-lessen werd .js als 'other' geclassificeerd en stond het niet in
  // textKinds. Een JavaScript-bestand telt dus mee in het bestandsoverzicht,
  // ook nu er geen concept meer in de JS-broncode zoekt.
  it('herkent een JavaScript-bestand als JavaScript', () => {
    expect(fullstackConfig.classify('static/js/app.js')).toBe('js');
    expect(fullstackConfig.textKinds).toContain('js');
  });

  it('kijkt naar de koppeling, niet naar wat er in het JavaScript staat', () => {
    // querySelector en addEventListener horen bij de web-cursus en worden daar
    // nagekeken. Fullstack toetst alleen dat het bestand netjes in static/js/
    // staat en vanuit de HTML gekoppeld is.
    const report = analyze(
      files({
        'templates/form.html': '<script src="/static/js/app.js" defer></script>',
        'static/js/app.js': [
          'const veld = document.querySelector("#bericht-veld");',
          'veld.addEventListener("input", function () {});',
        ].join('\n'),
      }),
      fullstackConfig,
    );

    const jsConcepten = [...fullstackConfig.concepts, ...(fullstackConfig.extra ?? [])]
      .filter((c) => c.subject === 'js')
      .map((c) => c.id);
    expect(jsConcepten).toEqual(['js-bestand-koppelen']);
    expect(perId(report).get('js-bestand-koppelen')).toBe(true);
  });

  it('een inline script-blok telt niet als koppelen', () => {
    // De cursus leert een apart bestand in static/js/, gemount door FastAPI.
    const report = analyze(
      files({
        'templates/form.html':
          '<script>document.querySelector("#x").addEventListener("click", f);</script>',
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('js-bestand-koppelen')).toBe(false);
  });

  it('onderscheidt een template met een lus van een template met alleen variabelen', () => {
    const metLus = analyze(
      files({
        'templates/berichten.html':
          '{% if berichten %}<ul>{% for b in berichten %}<li>{{ b.naam }}</li>{% endfor %}</ul>{% endif %}',
      }),
      fullstackConfig,
    );
    const lus = perId(metLus);
    expect(lus.get('html-jinja-loop')).toBe(true);
    expect(lus.get('if-else')).toBe(true);
    expect(lus.get('html-jinja-var')).toBe(true);

    const zonderLus = analyze(
      files({ 'templates/groet.html': '<h1>Hallo {{ naam }}</h1>' }),
      fullstackConfig,
    );
    const plat = perId(zonderLus);
    expect(plat.get('html-jinja-var')).toBe(true);
    expect(plat.get('html-jinja-loop')).toBe(false);
    expect(plat.get('if-else')).toBe(false);
  });

  // De htmx-concepten en include staan in geen enkele fixture; zonder deze
  // test zou een kapotte regex ze stil op nul houden.
  it('herkent htmx, DELETE en include', () => {
    const report = analyze(
      files({
        'main.py': [
          '@app.delete("/bericht/{sleutel}")',
          'async def weg(sleutel: str):',
          '    pass',
        ].join('\n'),
        'templates/berichten.html': [
          '<script src="/static/js/htmx.min.js" defer></script>',
          '<script src="/static/js/app.js" defer></script>',
          '<form hx-post="/gastenboek" hx-target="#berichten-lijst">',
          '<div id="berichten-lijst" hx-get="/berichten/lijst" hx-trigger="every 10s">',
          '{% include "berichten_lijst.html" %}',
        ].join('\n'),
      }),
      fullstackConfig,
    );
    const gevonden = perId(report);

    expect(gevonden.get('fastapi-delete')).toBe(true);
    expect(gevonden.get('htmx-koppelen')).toBe(true);
    expect(gevonden.get('htmx-verzoek')).toBe(true);
    expect(gevonden.get('htmx-target')).toBe(true);
    expect(gevonden.get('htmx-trigger')).toBe(true);
    expect(gevonden.get('html-jinja-include')).toBe(true);
    // app.js alleen is geen htmx.
    const zonder = analyze(
      files({ 'templates/a.html': '<script src="/static/js/app.js" defer></script>' }),
      fullstackConfig,
    );
    expect(perId(zonder).get('htmx-koppelen')).toBe(false);
  });
});

describe('fullstackConfig — de leerdoelen', () => {
  const leerdoelen = leesLeerdoelen(leerdoelenJson);

  it('volgt het tabblad fullstack van het beoordelingsblad', () => {
    // Het blad zoals de docent het invulde, met de twee startkolommen als
    // niveau 1 en 2. Een verschuiving hoort een bewuste keuze te zijn, geen
    // bijvangst van een nieuwe les; vandaar de hele tabel. Twee tikfouten van
    // het blad zijn hersteld ("reponsetype", "een genested dictionary"), en
    // twee woorden zijn die van de cursus geworden: "developtools" heet in de
    // lessen ontwikkelaarstools, "Sessions" heet sessies.
    const B = 'basis';
    const G = 'gevorderd';
    const E = 'expert';
    const blad = [
      ['virtual environment en FastAPI package installeren', B, B],
      ['FastAPI applicatie starten', B, B],
      ['je kunt de ontwikkelaarstools gebruiken om te kijken wat de browser doet', B, B],
      ['FileResponse als responstype', B, B],
      ['HTMLResponse als responstype', B, B],
      ['meerdere GET-routes', B, B],
      ['CSS importeren van los bestand', B, B],
      ['afbeelding importeren van los bestand', B, B],
      ["links tussen pagina's via endpoint", B, B],
      ['Jinja2 template met variabelen', G, B],
      ['data opslaan met sqlitedict', B, B],
      ['data uitlezen met sqlitedict', B, B],
      ['formulier data opslaan via sqlitedict', G, B],
      ['een geneste dictionary in sqlitedict', E, G],
      ['Een dictionary aanpassen: ophalen, aanpassen, terugzetten', E, B],
      ['Doorsturen na opslaan (redirect)', G, B],
      ['if else in python of jinja2 template', G, G],
      ['Registreren: een account opslaan', G, B],
      ['gebruiker laten inloggen', G, G],
      ['Inloggen: een wachtwoord controleren', G, G],
      ['path parameters', E, G],
      ['htmx', E, G],
      ['Cookies', E, G],
      ['Sessies', E, G],
    ];
    expect(leerdoelen.niveaus.map((n) => n.id)).toEqual(['1', '2', '3']);
    const fastapi = leerdoelenJson.concepten.filter((c) => c.onderwerp === 'fastapi');
    expect(fastapi.map((c) => [c.concept, c['1'], c['2']])).toEqual(blad);
    // Op niveau 3 telt FastAPI niet mee: dat niveau gaat over Linux,
    // Veiligheid en Online zetten.
    expect(fastapi.filter((c) => c['3'] !== null).map((c) => c.id)).toEqual([]);
  });

  it('niveau 3 is Linux, Veiligheid en Online zetten, met basis, gevorderd en expert', () => {
    // Niet van het blad, maar een opzet uit de lessen van de drie routes, met
    // de verschuivingen van de docent: Argon2 naar basis, de Dockerfile en
    // compose.yaml naar gevorderd, en de echte server (firewall, HTTPS,
    // back-up, uitrollen) naar expert. Daarna (november 2026) ssh met een
    // sleutelpaar, de 403 en de limiet met slowapi naar gevorderd. Vandaar ook hier de hele tabel:
    // een verschuiving is een keuze.
    const B = 'basis';
    const G = 'gevorderd';
    const E = 'expert';
    const niveau3 = [
      ['linux', 'door mappen lopen en bestanden lezen (cd, ls, cat)', B],
      ['linux', 'bestanden maken, kopiëren, verplaatsen en weggooien', B],
      ['linux', 'rechten lezen met ls -l: eigenaar, groep en rwx', B],
      ['linux', "programma's installeren met sudo apt", B],
      ['linux', 'een bestand bewerken met nano', B],
      ['linux', 'inloggen op een andere computer met ssh en een sleutelpaar', G],
      ['linux', 'zoeken met grep en de pipe', G],
      ['linux', 'processen en diensten bekijken, starten en stoppen (ps, systemctl)', G],
      ['linux', 'rechten en groepen aanpassen (chmod, usermod)', G],
      ['linux', 'bestanden kopiëren met scp en een tunnel met ssh', G],
      ['veiligheid', 'de handleiding op /docs uitzetten', B],
      ['veiligheid', 'een .gitignore, zodat databases en geheimen niet in je repository komen', B],
      ['veiligheid', 'invoer controleren met grenzen in Form', B],
      ['veiligheid', 'HTML van een bezoeker blijft tekst (templates escapen, geen |safe)', B],
      ['veiligheid', 'op de server controleren wie iets mag, met 403', G],
      ['veiligheid', 'een limiet op verzoeken met slowapi', G],
      ['veiligheid', 'cookies afschermen met httponly en samesite', G],
      ['veiligheid', 'wachtwoorden als hash opslaan met Argon2', B],
      ['veiligheid', 'inlogpogingen beperken', G],
      ['online', 'de packages van je project in requirements.txt', B],
      ['online', 'een README in je repository', B],
      ['online', 'je project in Ubuntu ophalen en draaien (git clone, venv, fastapi run)', B],
      ['online', 'je site in een image met een Dockerfile', G],
      ['online', 'alles in één compose.yaml, met een volume voor je databases', G],
      ['online', 'een server met een eigen gebruiker, waarop je alleen met een sleutel inlogt', G],
      ['online', 'de server dichtzetten: firewall en automatische updates', E],
      ['online', 'je site op je domein met HTTPS via Traefik', E],
      ['online', 'een back-up maken en terugzetten', E],
      ['online', 'een nieuwe versie uitrollen', E],
    ];
    expect(leerdoelen.onderwerpen).toEqual([
      { id: 'fastapi', label: 'FastAPI' },
      { id: 'linux', label: 'Linux' },
      { id: 'veiligheid', label: 'Veiligheid' },
      { id: 'online', label: 'Online zetten' },
    ]);
    const rest = leerdoelenJson.concepten.filter((c) => c.onderwerp !== 'fastapi');
    expect(rest.map((c) => [c.onderwerp, c.concept, c['3']])).toEqual(niveau3);
    // Op niveau 1 en 2 tellen ze niet mee.
    expect(rest.filter((c) => c['1'] !== null || c['2'] !== null).map((c) => c.id)).toEqual([]);
    // Een gevorderd concept in elk onderwerp: een onderwerp zonder gevorderd
    // telt voor gevorderd niet mee, en dan wordt gevorderd te makkelijk
    // (moeilijkheidVoorstel).
    for (const o of ['linux', 'veiligheid', 'online']) {
      expect(
        niveau3.some(([on, , m]) => on === o && m === G),
        o,
      ).toBe(true);
    }
  });

  it('geeft elk concept uit de leerdoelen een detectie, in dezelfde volgorde', () => {
    expect(fullstackConfig.concepts.map((c) => c.id)).toEqual(
      leerdoelen.concepten.map((c) => c.id),
    );
    // Ook gebruikt is wat het blad niet noemt; een id staat nooit in allebei.
    const rijen = new Set(leerdoelen.concepten.map((c) => c.id));
    expect((fullstackConfig.extra ?? []).filter((c) => rijen.has(c.id))).toEqual([]);
  });

  it('geeft een toelichting als een les net zo heet als een andere rij', () => {
    // "gebruiker laten inloggen" en "Inloggen: een wachtwoord controleren"
    // leer je allebei in de les met die tweede naam. Zonder toelichting stond
    // er bij de ene rij "Leer het in: Inloggen: een wachtwoord controleren"
    // en bij de andere dezelfde tekst als concept, op niveau 1 en 2 allebei
    // onder gevorderd.
    const docs = fileURLToPath(new URL('../../docs/', import.meta.url));
    const titel = (les: string) => {
      const pad = ['.mdx', '.md'].map((e) => join(docs, les + e)).find((p) => existsSync(p));
      return pad ? readFileSync(pad, 'utf8').match(/^# (.*)$/m)?.[1] : undefined;
    };
    // De les van Fullstack zelf: een leerdoel kan ook naar een les in een
    // andere cursus wijzen (site:web/…), naast die van Fullstack.
    const rijen = leerdoelenJson.concepten.map(
      (c): { id: string; concept: string; les: string; toelichting?: string } => ({
        ...c,
        les: eigenLes(c.les),
      }),
    );
    const namen = new Set(rijen.map((c) => c.concept));
    const verwarrend = rijen.filter(
      (c) =>
        namen.has(titel(c.les) ?? '') &&
        rijen.some((ander) => ander.les === c.les && ander.id !== c.id),
    );
    expect(verwarrend.map((c) => c.id)).toEqual(['account-inloggen', 'account-wachtwoord']);
    for (const c of verwarrend) expect(c.toelichting, c.id).toBeTruthy();
  });

  it('kijkt alleen met de hand na wat in geen ingeleverd bestand staat', () => {
    // Een venv leest de nakijker niet in, wat je in de browser doet staat in
    // geen bestand, en wat je in een terminal of op een server doet ook niet.
    // De rest moet uit het project te halen zijn. Of een template |safe op
    // tekst van een bezoeker zet, beoordeelt de docent: wie niets doet,
    // doet het goed.
    expect(
      fullstackConfig.concepts.filter((c) => c.detect.type === 'handmatig').map((c) => c.id),
    ).toEqual([
      'fastapi-installeren',
      'browser-devtools',
      'lx-mappen',
      'lx-bestanden',
      'lx-rechten',
      'lx-apt',
      'lx-nano',
      'lx-ssh',
      'lx-zoeken',
      'lx-diensten',
      'lx-groepen',
      'lx-scp',
      'vh-xss',
      'on-linux',
      'on-server',
      'on-dichtzetten',
      'on-https',
      'on-backup',
      'on-nieuwe-versie',
    ]);
  });

  it('maakt van de drie niveaus leerroutes met elk een eigen verdeling', () => {
    expect(fullstackConfig.tracks).toEqual([
      { id: '1', label: 'Niveau 1' },
      { id: '2', label: 'Niveau 2' },
      { id: '3', label: 'Niveau 3' },
    ]);
    const telling = (route: string, m: string) =>
      fullstackConfig.concepts.filter((c) => inTrack(c, route) && levelVoor(c, route) === m).length;
    expect([telling('1', 'basis'), telling('1', 'gevorderd'), telling('1', 'expert')]).toEqual([
      11, 7, 6,
    ]);
    expect([telling('2', 'basis'), telling('2', 'gevorderd'), telling('2', 'expert')]).toEqual([
      16, 8, 0,
    ]);
    expect([telling('3', 'basis'), telling('3', 'gevorderd'), telling('3', 'expert')]).toEqual([
      13, 12, 4,
    ]);
  });

  it('vindt in het eindproject van de basis elke rij van de basis', () => {
    // src/controle/referentie is letterlijk de laatste stand van main.py uit
    // de lessen (controleer.test.ts houdt dat bij). Wat de basis leert, moet
    // de nakijker daar terugvinden; anders scoort een leerling die de cursus
    // afmaakt minder dan hij gedaan heeft.
    const referentie = fileURLToPath(new URL('../controle', import.meta.url));
    const gevonden = perId(analyze(leesFixture('referentie', referentie), fullstackConfig));
    const nietInDeBasis = [
      // handmatig
      'fastapi-installeren',
      'browser-devtools',
      // een los script in Gegevens opslaan, geen endpoint
      'db-aanpassen',
      // uitbreidingen
      'htmx-verzoek',
      'fastapi-cookie',
      'fastapi-sessie',
    ];
    // Alleen FastAPI: niveau 3 gaat over wat er na de basis komt.
    const gemist = leerdoelen.concepten
      .filter((c) => c.onderwerp === 'fastapi')
      .map((c) => c.id)
      .filter((id) => !nietInDeBasis.includes(id) && !gevonden.get(id));
    expect(gemist).toEqual([]);
    for (const id of nietInDeBasis) expect(gevonden.get(id), id).toBe(false);
  });

  it('telt POST /gastenboek uit de lessen zelf als formulierdata opslaan', () => {
    // Zijn handtekening staat over vier regels, met de `):` helemaal links.
    // Daar stopte de zoektocht naar het einde van de functie eerst, en dan
    // telde alleen het oude /opslaan in het referentieproject. Wie dat
    // endpoint weghaalt of zijn code laat opmaken, scoorde hier niet.
    const main = readFileSync(
      fileURLToPath(new URL('../controle/referentie/main.py', import.meta.url)),
      'utf8',
    );
    const begin = main.indexOf('@app.post("/gastenboek")');
    const eind = main.indexOf('\n@app', begin + 1);
    const endpoint = main.slice(begin, eind);
    expect(endpoint).toMatch(/\n\):\n/);
    expect(
      perId(analyze(files({ 'main.py': endpoint }), fullstackConfig)).get('db-formulier'),
    ).toBe(true);
  });
});

describe('fullstackConfig — de nieuwe rijen van het blad', () => {
  const gebruikt = (code: Record<string, string>) => perId(analyze(files(code), fullstackConfig));

  it('telt een tweede GET-route pas als meerdere routes', () => {
    const een = gebruikt({ 'main.py': '@app.get("/")\nasync def a():\n    return {}\n' });
    expect(een.get('fastapi-get')).toBe(true);
    expect(een.get('fastapi-routes')).toBe(false);
    const twee = gebruikt({
      'main.py':
        '@app.get("/")\nasync def a():\n    return {}\n@app.get("/b")\nasync def b():\n    return {}\n',
    });
    expect(twee.get('fastapi-routes')).toBe(true);
  });

  it('telt een link naar een route, niet naar een bestand of een andere site', () => {
    expect(gebruikt({ 'a.html': '<a href="/about">Over</a>' }).get('html-link')).toBe(true);
    expect(gebruikt({ 'a.html': '<a href="/static/a.pdf">pdf</a>' }).get('html-link')).toBe(false);
    expect(gebruikt({ 'a.html': '<a href="https://x.nl">x</a>' }).get('html-link')).toBe(false);
  });

  it('telt een template pas met variabelen', () => {
    const met = 'return templates.TemplateResponse(request, "a.html", {"naam": naam})';
    const zonder = 'return templates.TemplateResponse(request, "a.html")';
    expect(gebruikt({ 'main.py': met }).get('fastapi-templates')).toBe(true);
    expect(gebruikt({ 'main.py': zonder }).get('fastapi-templates')).toBe(false);
    // De oude vorm met alleen request zet niets in het template; met een
    // tweede sleutel wel.
    const alleenRequest = 'return templates.TemplateResponse("a.html", {"request": request})';
    const oudMetNaam =
      'return templates.TemplateResponse("a.html", {"request": request, "naam": naam})';
    expect(gebruikt({ 'main.py': alleenRequest }).get('fastapi-templates')).toBe(false);
    expect(gebruikt({ 'main.py': oudMetNaam }).get('fastapi-templates')).toBe(true);
  });

  it('herkent de database aan de naam na as, ook als die niet db heet', () => {
    const code = [
      'with SqliteDict("gebruikers.db") as gebruikers:',
      '    gebruikers[naam] = wachtwoord',
      '    gebruikers.commit()',
    ].join('\n');
    const g = gebruikt({ 'main.py': code });
    expect(g.get('db-write')).toBe(true);
    expect(g.get('db-lezen')).toBe(false);
    // Een gewone dictionary is geen database.
    const dier = gebruikt({ 'main.py': 'DIEREN = {}\nDIEREN["kat"] = {"geluid": "miauw"}\n' });
    expect(dier.get('db-write')).toBe(false);
    expect(dier.get('db-dictionary')).toBe(false);
  });

  it('telt uitlezen met indexeren, get, items en in, maar opslaan niet als uitlezen', () => {
    const lees = (regel: string) =>
      gebruikt({ 'main.py': `with SqliteDict("a.db") as db:\n    ${regel}\n` }).get('db-lezen');
    expect(lees('print(db["naam"])')).toBe(true);
    expect(lees('x = db.get(sleutel)')).toBe(true);
    expect(lees('alles = list(db.items())')).toBe(true);
    expect(lees('if naam in db:')).toBe(true);
    expect(lees('db["naam"] = "Sam"')).toBe(false);
  });

  it('telt formulierdata opslaan alleen als Form en database in hetzelfde endpoint staan', () => {
    const samen = [
      '@app.post("/opslaan")',
      'async def opslaan(naam: str = Form(...)):',
      '    with SqliteDict("namen.db") as db:',
      '        db["naam"] = naam',
      '        db.commit()',
    ].join('\n');
    expect(gebruikt({ 'main.py': samen }).get('db-formulier')).toBe(true);
    const los = [
      '@app.post("/groet")',
      'async def groet(naam: str = Form(...)):',
      '    return {"naam": naam}',
      '',
      'with SqliteDict("namen.db") as db:',
      '    db["teller"] = 1',
    ].join('\n');
    expect(gebruikt({ 'main.py': los }).get('db-formulier')).toBe(false);
  });

  it('telt een dictionary als waarde, en aanpassen alleen met terugzetten', () => {
    const goed = [
      'with SqliteDict("mijn_data.db") as db:',
      '    db["sara"] = {"klas": "5A", "vakken": []}',
      '    sara = db["sara"]',
      '    sara["klas"] = "5B"',
      '    db["sara"] = sara',
      '    db.commit()',
    ].join('\n');
    const g = gebruikt({ 'main.py': goed });
    expect(g.get('db-dictionary')).toBe(true);
    expect(g.get('db-aanpassen')).toBe(true);
    // De fout uit de les: een kopie aanpassen verandert het bestand niet.
    const kopie = [
      'with SqliteDict("mijn_data.db") as db:',
      '    db["sara"]["klas"] = "5B"',
      '    sara = db["sara"]',
      '    sara["vakken"].append("Duits")',
      '    db.commit()',
    ].join('\n');
    expect(gebruikt({ 'main.py': kopie }).get('db-aanpassen')).toBe(false);
  });

  it('telt elk blok van de les Aanpassen dat ophaalt, aanpast en terugzet', () => {
    // De herkenning eiste een sleutel die direct een nieuwe waarde kreeg
    // (`sara["klas"] = …`). Het voorbeeld van de les, `sara["vakken"].append`,
    // en de antwoorden van opdracht 4 (`remove`) en 5 (het scorebord) telden
    // niet: een leerling die precies deed wat de les vroeg, scoorde hier niets.
    // Elk blok apart, want samen haalde één blok de rest erdoorheen.
    const les = readFileSync(
      fileURLToPath(new URL('../../docs/FastAPI/sqlitedict/aanpassen.mdx', import.meta.url)),
      'utf8',
    );
    const blokken = [...les.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
    const terugzetten = (b: string) =>
      [...b.matchAll(/^\s+(\w+)\s*=\s*db\s*(?:\[|\.get\s*\()/gm)].some((m) =>
        new RegExp(String.raw`^\s+db\s*\[[^\]]+\]\s*=\s*${m[1]}\s*$`, 'm').test(b),
      );
    const metTerugzetten = blokken.filter(terugzetten);
    expect(metTerugzetten.length).toBeGreaterThanOrEqual(4);

    const gemist = metTerugzetten.filter((b) => !gebruikt({ 'main.py': b }).get('db-aanpassen'));
    expect(gemist).toEqual([]);
    // En een blok dat een kopie aanpast zonder terugzetten, telt nog steeds niet.
    const zonder = blokken.filter((b) => /SqliteDict/.test(b) && !terugzetten(b));
    expect(zonder.filter((b) => gebruikt({ 'main.py': b }).get('db-aanpassen'))).toEqual([]);
  });

  it('telt aanpassen met een lijstmethode, een diepere sleutel of +=', () => {
    const blok = (aanpassen: string) =>
      [
        'with SqliteDict("scores.db") as db:',
        '    speler = db.get(naam, {"scores": [], "punten": 0})',
        `    ${aanpassen}`,
        '    db[naam] = speler',
        '    db.commit()',
      ].join('\n');
    for (const a of [
      'speler["scores"].append(score)',
      'speler["scores"].insert(0, score)',
      'speler["scores"][0] = score',
      'speler["punten"] += 1',
    ]) {
      expect(gebruikt({ 'main.py': blok(a) }).get('db-aanpassen'), a).toBe(true);
    }
    // De variabele zelf opnieuw toewijzen is geen aanpassen van de dictionary.
    expect(gebruikt({ 'main.py': blok('speler = {}') }).get('db-aanpassen')).toBe(false);
  });

  it('telt een if in Python of in een template', () => {
    expect(gebruikt({ 'main.py': 'if naam in db:\n    pass' }).get('if-else')).toBe(true);
    expect(gebruikt({ 'a.html': '{% if berichten %}x{% endif %}' }).get('if-else')).toBe(true);
    expect(gebruikt({ 'main.py': 'verschil = 3\nprint("if")' }).get('if-else')).toBe(false);
    // Ook op een latere regel: dat hangt aan de vlag m van het patroon.
    expect(gebruikt({ 'main.py': 'x = 1\n\nif x > 0:\n    pass' }).get('if-else')).toBe(true);
    // {%- … %} is dezelfde tag, met de witruimte ervoor weggehaald.
    const strak = gebruikt({
      'a.html':
        '{%- if berichten %}{%- for b in berichten %}{%- include "b.html" %}{% endfor %}{% endif %}',
    });
    expect(strak.get('if-else')).toBe(true);
    expect(strak.get('html-jinja-loop')).toBe(true);
    expect(strak.get('html-jinja-include')).toBe(true);
  });

  it('onderscheidt registreren, inloggen en het wachtwoord controleren', () => {
    const g = gebruikt({
      'main.py': [
        '@app.post("/registreer")',
        'async def registreer(naam: str = Form(...), wachtwoord: str = Form(...)):',
        '    pass',
        '@app.post("/gastenboek")',
        'async def opslaan(naam: str = Form(...), wachtwoord: str = Form(...)):',
        '    if gebruikers.get(naam) != wachtwoord:',
        '        raise HTTPException(status_code=401)',
      ].join('\n'),
      'static/pages/gastenboek_form.html':
        '<form action="/gastenboek" method="post"><input type="password" name="wachtwoord"></form>',
    });
    expect(g.get('account-registreren')).toBe(true);
    expect(g.get('account-inloggen')).toBe(true);
    expect(g.get('account-wachtwoord')).toBe(true);
    // Alleen een registreerformulier is nog geen inloggen.
    const alleen = gebruikt({
      'static/pages/registreer.html':
        '<form action="/registreer" method="post"><input type="password" name="wachtwoord"></form>',
    });
    expect(alleen.get('account-inloggen')).toBe(false);
    // "Aanmelden" is in het Nederlands meestal inloggen, niet registreren.
    expect(
      gebruikt({ 'main.py': '@app.post("/aanmelden")\nasync def a():\n    pass' }).get(
        'account-registreren',
      ),
    ).toBe(false);
    expect(alleen.get('account-wachtwoord')).toBe(false);
  });
});

describe('fullstackConfig — niveau 3', () => {
  const docs = fileURLToPath(new URL('../../docs/', import.meta.url));
  const pythonUit = (les: string) => {
    const pad = ['.mdx', '.md'].map((e) => join(docs, les + e)).find((p) => existsSync(p));
    const tekst = pad ? readFileSync(pad, 'utf8') : '';
    return [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
  };
  const rijen = leerdoelenJson.concepten.filter((c) => c.onderwerp !== 'fastapi');
  const inCode = rijen.filter((c) => {
    const detect = fullstackConfig.concepts.find((x) => x.id === c.id)?.detect;
    return detect?.type === 'regex';
  });

  it('herkent elke rij in de code van de les die hem leert', () => {
    // Zo loopt de herkenning niet uit de pas met wat de les de leerling laat
    // schrijven: een regex die alleen op een eigen voorbeeld past, telt hier
    // niet.
    expect(inCode.map((c) => c.id)).toEqual([
      'vh-docs',
      'vh-invoer',
      'vh-toegang',
      'vh-limiet',
      'vh-cookies',
      'vh-hash',
      'vh-pogingen',
    ]);
    const gemist = inCode.filter((c) => {
      const gevonden = perId(
        analyze(files({ 'main.py': pythonUit(eigenLes(c.les)) }), fullstackConfig),
      );
      return !gevonden.get(c.id);
    });
    expect(gemist.map((c) => `${c.id} in ${c.les}`)).toEqual([]);
  });

  it('telt niet wat erop lijkt', () => {
    const gevonden = perId(
      analyze(
        files({
          'main.py': [
            'app = FastAPI(title="Gastenboek")',
            'async def opslaan(bericht: str = Form(...)):',
            '    raise HTTPException(status_code=404)',
            '    raise HTTPException(status_code=4031)',
            'limiter = Limiter(key_func=get_remote_address)',
            'antwoord.set_cookie("sessie_id", sessie_id, httponly=False)',
            'wachtwoord = sha256(wachtwoord.encode()).hexdigest()',
            '@limiter.limit("5/minute")',
            '@app.post("/inloggen")',
          ].join('\n'),
        }),
        fullstackConfig,
      ),
    );
    // Een FastAPI zonder docs_url=None, Form zonder grens, een 404, een
    // Limiter zonder decorator, httponly=False, sha256 in plaats van
    // Argon2, en de limiet boven @app.post (dan telt slowapi stil niets).
    for (const id of [
      'vh-docs',
      'vh-invoer',
      'vh-toegang',
      'vh-cookies',
      'vh-hash',
      'vh-pogingen',
    ]) {
      expect(gevonden.get(id), id).toBe(false);
    }
    // De decorator staat er wel, dus de limiet op verzoeken telt.
    expect(gevonden.get('vh-limiet')).toBe(true);
  });

  it('stelt de moeilijkheid voor met alleen de onderwerpen van het niveau', () => {
    // Een rapport waarin precies deze concepten zijn toegepast (handmatig
    // aangevinkt of herkend, voor het voorstel maakt dat niet uit).
    const leeg = analyze({}, fullstackConfig);
    const voorstel = (track: string, ids: string[]) =>
      moeilijkheidVoorstel(
        voorstelOnderdelen(
          { ...leeg, concepts: leeg.concepts.map((c) => ({ ...c, used: ids.includes(c.id) })) },
          fullstackConfig,
          track,
        ),
      ).moeilijkheid;
    const basis = ['lx-mappen', 'vh-docs', 'on-readme'];
    const gevorderd = [...basis, 'lx-zoeken', 'vh-cookies', 'on-compose'];
    expect(voorstel('3', basis)).toBe('basis');
    expect(voorstel('3', gevorderd)).toBe('gevorderd');
    // Expert hangt alleen aan Online zetten: Linux en Veiligheid hebben
    // op niveau 3 geen expert, en een onderwerp zonder concepten op een
    // moeilijkheid telt daar niet mee.
    expect(voorstel('3', [...gevorderd, 'on-https'])).toBe('expert');
    // Op niveau 1 tellen de nieuwe onderwerpen niet: alleen FastAPI.
    expect(voorstel('1', ['lx-mappen', 'vh-docs', 'on-readme'])).toBe('niet-aan-basis');
    // FastAPI is daar het enige onderwerp, dus tellen de groepen: één route
    // met een path parameter gaf eerst expert (bij creëren een 10).
    expect(voorstel('1', ['fastapi-app', 'fastapi-path-param'])).toBe('niet-aan-basis');
    const basis1 = ['fastapi-app', 'fastapi-routes', 'html-css-link', 'db-write'];
    expect(voorstel('1', basis1)).toBe('basis');
    expect(voorstel('1', [...basis1, 'fastapi-path-param'])).toBe('basis');
    // Gevorderd vraagt iets gevorderds in elke groep die gevorderde concepten
    // heeft: Templates, Gegevens opslaan en Accounts. Pagina's en routes en
    // Uitbreidingen hebben op niveau 1 alleen expert; die tellen pas voor
    // expert. Eerst telden ze ook voor gevorderd, en vroeg gevorderd zo een
    // path parameter en een htmx-verzoek: gevorderd en expert vielen samen.
    const gevorderd1 = [...basis1, 'fastapi-templates', 'fastapi-redirect', 'account-inloggen'];
    expect(voorstel('1', gevorderd1)).toBe('gevorderd');
    expect(
      voorstel(
        '1',
        gevorderd1.filter((id) => id !== 'account-inloggen'),
      ),
    ).toBe('basis');
    // Expert vraagt een expertconcept in elke groep die er een heeft.
    const expert1 = [...gevorderd1, 'fastapi-path-param', 'db-dictionary'];
    expect(voorstel('1', expert1)).toBe('gevorderd');
    expect(voorstel('1', [...expert1, 'htmx-verzoek'])).toBe('expert');
  });

  it('herkent de bestanden van een project dat online staat aan hun naam', () => {
    const met = perId(
      analyze(
        files({
          'main.py': 'app = FastAPI()',
          '.gitignore': '.venv/\n*.db\n',
          'requirements.txt': 'fastapi[standard]\n',
          'README.md': '# Gastenboek\n',
          Dockerfile: 'FROM python:3.13-slim\n',
          'compose.yaml': 'services:\n',
        }),
        fullstackConfig,
      ),
    );
    for (const id of [
      'vh-gitignore',
      'on-requirements',
      'on-readme',
      'on-dockerfile',
      'on-compose',
    ]) {
      expect(met.get(id), id).toBe(true);
    }
    // In een map telt ook; een bestand dat zo begint niet.
    const anders = perId(
      analyze(
        files({
          'gastenboek/Dockerfile': 'FROM python:3.13-slim\n',
          'Dockerfile.oud': '',
          'requirements-dev.txt': '',
          'docker-compose.yml': 'services:\n',
        }),
        fullstackConfig,
      ),
    );
    expect(anders.get('on-dockerfile')).toBe(true);
    expect(anders.get('on-compose')).toBe(true);
    expect(anders.get('on-requirements')).toBe(false);
  });
});

describe('fullstackConfig — wat niet van de leerling is, en wat er net naast ligt', () => {
  const ids = (entries: Record<string, string>) => perId(analyze(files(entries), fullstackConfig));

  it('telt controleer.py van de cursus niet als code van de leerling', () => {
    const controleer = readFileSync(
      fileURLToPath(new URL('../../static/controleer.py', import.meta.url)),
      'utf8',
    );
    const report = analyze(
      files({
        'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n',
        'controleer.py': controleer,
      }),
      fullstackConfig,
    );
    const g = perId(report);
    for (const id of ['fastapi-path-param', 'fastapi-cookie', 'if-else', 'fastapi-redirect']) {
      expect(g.get(id), id).toBe(false);
    }
    expect(report.warnings.join(' ')).toContain('controleer.py');
  });

  it('telt niets in commentaar, een docstring of alleen de import-regel', () => {
    const g = ids({
      'main.py': [
        'from fastapi.responses import RedirectResponse, HTMLResponse',
        '"""Later: SqliteDict("a.db") as db: db["a"] = {"b": 1}"""',
        '# later: @app.get("/bericht/{sleutel}")',
      ].join('\n'),
      'templates/a.html': '<!-- <button hx-get="/tijd">Tijd</button> -->',
    });
    for (const id of [
      'fastapi-redirect',
      'fastapi-html-response',
      'fastapi-path-param',
      'db-dictionary',
      'htmx-verzoek',
    ]) {
      expect(g.get(id), id).toBe(false);
    }
    expect(ids({ 'main.py': 'if __name__ == "__main__":\n    pass' }).get('if-else')).toBe(false);
  });

  it('herkent een router, een globale database en een context in een variabele', () => {
    const g = ids({
      'routes.py': [
        'router = APIRouter()',
        '@router.get("/a")',
        'def a(): pass',
        '@router.get("/dier/{naam}")',
        'def b(naam): pass',
        '@router.post("/registreer")',
        'def c(): pass',
      ].join('\n'),
      'main.py': [
        'db = SqliteDict(os.path.join("data", "g.db"), autocommit=True)',
        '',
        '@app.post("/bericht")',
        'def opslaan(tekst: str = Form(...)):',
        '    db["x"] = {"tekst": tekst}',
        '',
        '@app.get("/")',
        'def home(request: Request):',
        '    context = {"berichten": db.items()}',
        '    return templates.TemplateResponse(request, "home.html", context)',
        '',
        '@app.delete("/x")',
        'def weg():',
        '    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)',
      ].join('\n'),
    });
    for (const id of [
      'fastapi-routes',
      'fastapi-path-param',
      'account-registreren',
      'db-write',
      'db-lezen',
      'db-formulier',
      'db-dictionary',
      'fastapi-templates',
      'vh-toegang',
    ]) {
      expect(g.get(id), id).toBe(true);
    }
  });

  it('ziet het wachtwoord controleren, niet het herhalen bij registreren', () => {
    const ww = (code: string) => ids({ 'main.py': code }).get('account-wachtwoord');
    expect(ww('if opgeslagen != password:\n    pass')).toBe(true);
    expect(ww('if wachtwoord != herhaal:\n    pass')).toBe(false);
    expect(ww('if wachtwoord == "":\n    pass')).toBe(false);
    // Een registreerformulier met twee wachtwoordvelden is geen inloggen,
    // ook niet naar /aanmelden.
    const form = (velden: number) =>
      ids({
        'templates/a.html': `<form action="/aanmelden">${'<input type="password">'.repeat(velden)}</form>`,
      }).get('account-inloggen');
    expect(form(1)).toBe(true);
    expect(form(2)).toBe(false);
  });

  it('telt een stylesheet van een CDN niet als eigen CSS-bestand', () => {
    const css = (href: string) =>
      ids({ 'templates/a.html': `<link rel="stylesheet" href="${href}">` }).get('html-css-link');
    expect(css('https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css')).toBe(false);
    expect(css('/static/stijl.css')).toBe(true);
  });

  it('opent een beoordeling van vóór de niveaus op niveau 1', () => {
    expect(fullstackConfig.zonderLeerroute).toBe('1');
  });
});

// De review van november 2026 van de upload tool vond deze gemiste en valse
// herkenningen. Elk geval is een stukje code zoals een leerling het schrijft.
describe('fullstackConfig — review van de upload tool', () => {
  const met = (id: string, entries: Record<string, string>) =>
    perId(analyze(files(entries), fullstackConfig)).get(id);
  const py = (id: string, code: string) => met(id, { 'main.py': code });

  it('registreren en inloggen met Engelse namen', () => {
    expect(py('account-registreren', '@app.post("/register")\ndef r(): pass')).toBe(true);
    expect(py('account-registreren', '@app.post("/sign-up")\ndef r(): pass')).toBe(true);
    expect(py('account-registreren', '@app.post("/account/inloggen")\ndef r(): pass')).toBe(false);
    // Een registreerformulier met één wachtwoordveld is geen inlogformulier.
    const form = (action: string) =>
      met('account-inloggen', {
        'templates/a.html': `<form method="post" action="${action}"><input name="naam"><input type="password" name="password"></form>`,
      });
    expect(form('/register')).toBe(false);
    expect(form('/signup')).toBe(false);
    expect(form('/inloggen')).toBe(true);
  });

  it('het wachtwoord controleren, met elke naam van de leerling', () => {
    for (const code of [
      'if account["wachtwoord"] != invoer:',
      'if opgeslagen != ingevuld_wachtwoord:',
      'if gebruikers.get(naam) != wachtwoord_invoer:',
      'if gebruikers.get(naam) != pwd:',
    ])
      expect(py('account-wachtwoord', code), code).toBe(true);
    // Het herhaalveld bij registreren is geen controle.
    for (const code of [
      'if password != password_confirm:',
      'if confirm_password != password:',
      'if wachtwoord != wachtwoord_opnieuw:',
      'if wachtwoord != bevestig_wachtwoord:',
      'if wachtwoord == "":',
      'if form["password"] != form["password_confirm"]:',
      'if data["wachtwoord"] != data["wachtwoord_herhaal"]:',
      'if wachtwoord != form.get("wachtwoord_herhaal"):',
    ])
      expect(py('account-wachtwoord', code), code).toBe(false);
  });

  it('de handleiding uitzetten, ook met openapi_url', () => {
    expect(py('vh-docs', 'app = FastAPI(openapi_url=None)')).toBe(true);
    expect(py('vh-docs', 'app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)')).toBe(
      true,
    );
    expect(py('vh-docs', 'app = FastAPI(title="x")')).toBe(false);
  });

  it('een context in een variabele met request als eerste sleutel', () => {
    const code = [
      '@app.get("/berichten")',
      'async def berichten(request: Request):',
      '    context = {"request": request, "berichten": alle}',
      '    return templates.TemplateResponse("berichten.html", context)',
    ].join('\n');
    expect(py('fastapi-templates', code)).toBe(true);
  });

  it('een database die een functie zelf opent, en een dictionary uit een variabele', () => {
    const code = [
      '@app.post("/gastenboek")',
      'async def opslaan(naam: str = Form(...)):',
      '    db = SqliteDict("gastenboek.db")',
      '    nieuw = {"naam": naam}',
      '    db[naam] = nieuw',
      '    db.commit()',
      '    print(db.get(naam))',
      '    db.close()',
    ].join('\n');
    for (const id of ['db-write', 'db-lezen', 'db-formulier', 'db-dictionary'])
      expect(py(id, code), id).toBe(true);
    // Een gewone dictionary in een andere functie telt niet.
    const anders = [
      'def a():',
      '    db = SqliteDict("gastenboek.db")',
      '    db.close()',
      'def b():',
      '    DIEREN = {}',
      '    DIEREN["kat"] = {"x": 1}',
    ].join('\n');
    expect(py('db-write', anders)).toBe(false);
    expect(py('db-dictionary', anders)).toBe(false);
  });

  it('een plaatje van internet is geen eigen afbeelding', () => {
    const img = (src: string) =>
      met('html-img', { 'templates/a.html': `<img src="${src}" alt="">` });
    expect(img('https://example.com/a.png')).toBe(false);
    expect(img('//cdn.example.com/a.png')).toBe(false);
    expect(img('/static/logo.png')).toBe(true);
    expect(img("{{ url_for('static', path='logo.png') }}")).toBe(true);
    // data-src is niet het adres waar het plaatje nu vandaan komt.
    expect(
      met('html-img', {
        'templates/a.html': '<img data-src="https://x/a.png" src="/static/a.png" alt="">',
      }),
    ).toBe(true);
  });

  it('een leeg bestand van niveau 3 telt niet, een gevuld wel', () => {
    // De nakijker las deze bestanden niet: een lege Dockerfile gaf gevorderd.
    const ids = ['vh-gitignore', 'on-requirements', 'on-readme', 'on-dockerfile', 'on-compose'];
    const leeg = perId(
      analyze(
        files({
          'main.py': 'app = FastAPI()',
          '.gitignore': '',
          'requirements.txt': '\n',
          'README.md': '',
          Dockerfile: '# nog leeg\n',
          'compose.yaml': '',
        }),
        fullstackConfig,
      ),
    );
    for (const id of ids) expect(leeg.get(id), id).toBe(false);
    const gevuld = perId(
      analyze(
        files({
          'main.py': 'app = FastAPI()',
          '.gitignore': '# databases\n*.db\n',
          'requirements.txt': 'fastapi[standard]\n',
          'README.md': '# Gastenboek\n',
          Dockerfile: 'FROM python:3.13-slim\n',
          'compose.yaml': 'services:\n  gastenboek:\n',
        }),
        fullstackConfig,
      ),
    );
    for (const id of ids) expect(gevuld.get(id), id).toBe(true);
  });

  it('Ook gebruikt: gebruikt, niet alleen geïmporteerd, en van de database', () => {
    const alleenImport = 'from fastapi import FastAPI, HTTPException, Request\napp = FastAPI()';
    expect(py('fastapi-request', alleenImport)).toBe(false);
    expect(py('fastapi-httpexception', alleenImport)).toBe(false);
    expect(py('db-items', 'for k, v in DIEREN.items():\n    print(k)')).toBe(false);
    expect(
      py(
        'db-items',
        'with SqliteDict("a.db") as db:\n    for k, v in db.items():\n        print(k)',
      ),
    ).toBe(true);
    // Een APIRouter telt ook bij de losse endpoints.
    const router = '@router.get("/a")\ndef a(): pass\n@router.post("/b")\ndef b(): pass';
    expect(py('fastapi-get', router)).toBe(true);
    expect(py('fastapi-post', router)).toBe(true);
  });
});

describe('fullstackConfig — een padconcept en een bibliotheek', () => {
  it('een static/-map met alleen htmx.min.js is nog steeds een static/-map', () => {
    // De review van de Godot-nakijker liet een padconcept eerst elke
    // bibliotheek overslaan; dan verdween static/ uit de vroege htmx-lessen.
    const report = analyze(
      files({
        'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n',
        'templates/index.html': '<h1>Hoi</h1>',
        'static/js/htmx.min.js': '!function(e,t){"function"==typeof define}',
      }),
      fullstackConfig,
    );
    expect(perId(report).get('struct-static')).toBe(true);
  });
});
