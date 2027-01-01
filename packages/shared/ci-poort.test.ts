import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { RUNNERS, EIGEN_JOB, LANGE_JOBS, blokkenNodig } = require('./wijzigingen.js');

// De hostingbackend haalt elke `<site>-static` uit een run op, ook uit een
// mislukte run. De builds draaien tegelijk met de tests en uploaden
// `<site>-gebouwd`; alleen `publiceer` maakt er `<site>-static` van, en die
// wacht op groene tests. Zo kost het wachten op de tests geen bouwtijd meer,
// en gaat een nakijker met rode tests nog steeds niet live.

const workflow = readFileSync(
  new URL('../../.github/workflows/build.yml', import.meta.url),
  'utf8',
);

function job(naam: string): string {
  const begin = workflow.indexOf(`\n  ${naam}:\n`);
  expect(begin, `job ${naam} in build.yml`).toBeGreaterThan(-1);
  const rest = workflow.slice(begin + naam.length + 4);
  const eind = rest.search(/\n {2}[a-z-]+:\n/);
  return eind === -1 ? rest : rest.slice(0, eind);
}

const uploads = (tekst: string) =>
  [...tekst.matchAll(/uses: actions\/upload-artifact@\S+\n\s+with:\n\s+name: (.+)/g)].map(
    (m) => m[1],
  );

describe('de poort naar de hostingbackend', () => {
  it('build wacht niet op de tests en uploadt alleen <site>-gebouwd', () => {
    const build = job('build');
    expect(build).toMatch(/^ {4}needs: plan$/m);
    expect(uploads(build)).toEqual(['${{ matrix.site }}-gebouwd']);
  });

  it('alleen publiceer maakt <site>-static, na de build en groene (of overgeslagen) tests', () => {
    const publiceer = job('publiceer');
    expect(publiceer).toMatch(/^ {4}needs: \[plan, test, build\]$/m);
    expect(publiceer).toContain(
      "(needs.test.result == 'success' || needs.test.result == 'skipped')",
    );
    expect(publiceer).toContain('name: ${{ matrix.site }}-gebouwd');
    expect(uploads(publiceer)).toEqual(['${{ matrix.site }}-static']);
    // Nergens anders een -static: dan ging hij om de tests heen.
    const elders = workflow.replace(publiceer, '');
    expect(elders).not.toMatch(/name: \$\{\{ matrix\.site \}\}-static/);
  });

  // Een rode test die iemand later opnieuw draait, laat `publiceer` daarna
  // de bundle uit de eerste poging ophalen. Eerst bleef die één dag bestaan:
  // na een weekend publiceerde de herhaling niets meer. De test zelf heeft
  // `wijzigingen` nodig, dus zo lang moet de bundle minstens blijven.
  it('de gebouwde bundle blijft even lang als wijzigingen, voor een latere herhaling', () => {
    const bewaard = (naam: string) =>
      Number(
        workflow.match(
          new RegExp(`name: ${naam}\\n(?:\\s+[a-z-]+: .+\\n)*?\\s+retention-days: (\\d+)`),
        )?.[1],
      );
    expect(bewaard('wijzigingen')).toBeGreaterThanOrEqual(7);
    expect(bewaard('\\$\\{\\{ matrix\\.site \\}\\}-gebouwd')).toBe(bewaard('wijzigingen'));
  });

  // De backend heeft geen eigen kopie van het register meer (docs-management
  // #22): hij leest `sites.json` uit het artifact `registry` van een run op
  // main. Die job ontbrak, en toen gaf elke preview "onbekende host". De
  // namen hieronder zijn ARTIFACT_NAME en ARTIFACT_FILE in
  // backend/app/registry.py van docs-management.
  it('registry levert bij elke run sites.json voor de backend, los van het plan', () => {
    const registry = job('registry');
    expect(registry).not.toMatch(/^ {4}needs:/m);
    expect(registry).not.toMatch(/^ {4}if:/m);
    expect(registry).toContain('run: node scripts/sites-json.mjs > sites.json');
    expect(uploads(registry)).toEqual(['registry']);
    expect(registry).toMatch(/name: registry\n\s+path: sites\.json\n/);
    expect(registry).toContain('if-no-files-found: error');
    // Een verse backend zoekt het nieuwste register van main dat nog niet
    // verlopen is; de nachtelijke run vernieuwt het elke dag.
    const bewaard = Number(registry.match(/retention-days: (\d+)/)?.[1]);
    expect(bewaard).toBeGreaterThanOrEqual(30);
    expect(workflow).toMatch(/^ {2}schedule:\n {4}- cron: /m);
  });

  it('sites.json heeft de vorm die de backend leest', () => {
    const uit = JSON.parse(
      execFileSync('node', [new URL('../../scripts/sites-json.mjs', import.meta.url).pathname], {
        encoding: 'utf8',
      }),
    );
    const host = (url: string) => new URL(url).hostname;
    const vakken = new Set<string>();
    for (const vak of uit.subjects) {
      expect(vak, 'vak').toEqual(
        expect.objectContaining({ id: expect.any(String), label: expect.any(String) }),
      );
      expect(host(vak.url)).toMatch(/\.coderius\.nl$/);
      vakken.add(vak.id);
    }
    expect(uit.sites.length).toBeGreaterThan(1);
    for (const site of uit.sites) {
      expect(typeof site.id, 'id').toBe('string');
      expect(typeof site.label, site.id).toBe('string');
      expect(typeof site.path, site.id).toBe('string');
      expect(vakken, `vak van ${site.id}`).toContain(site.subject);
      if (site.legacyUrl) expect(host(site.legacyUrl), site.id).toBeTruthy();
      for (const oud of site.renamedFrom ?? []) {
        expect(oud, site.id).toEqual({ id: expect.any(String), path: expect.any(String) });
      }
    }
    expect(uit.home).toEqual(expect.objectContaining({ id: 'home', label: expect.any(String) }));
    expect(host(uit.home.url)).toBe('coderius.nl');
  });

  it('cross-links gebruikt de gebouwde bundles en wacht dus niet op de tests', () => {
    const crossLinks = job('cross-links');
    expect(crossLinks).toMatch(/^ {4}needs: \[plan, build, voorraad\]$/m);
    expect(crossLinks).toContain("pattern: '*-gebouwd'");
  });

  it('de verplichte check build telt publiceer mee, als de build nodig was', () => {
    const klaar = job('build-klaar');
    expect(klaar).toMatch(
      /^ {4}needs: \[plan, test, build, publiceer, voorraad, checks, cross-links[,\]]/m,
    );
    expect(klaar).toContain('oordeel publiceer "$PUBLICEER" "$NODIG_BUILD"');
  });
});

// De blokrunners (godot, fullstack, python, …) draaien de codevoorbeelden uit
// de lessen. Ze telden eerst niet mee voor de verplichte check build: een PR
// met kapotte voorbeelden werd groen, en nu de builds niet meer op de tests
// wachten was build zelfs groen terwijl fullstack nog liep. Daarom geldt het
// voor elke job in de workflow: hij telt mee, of hij staat hieronder met een
// reden. Zo valt ook een nieuwe job op die niemand aan build-klaar toevoegde.
describe('de verplichte check build', () => {
  const TELT_NIET: Record<string, string> = {
    tekst: 'een spel- of stijlfout mag een merge niet tegenhouden (keuze van de opdrachtgever)',
    nachtmelding: 'draait na de check en meldt alleen zijn uitkomst (nachtmelding.test.ts)',
  };
  // Zijn oordeel staat vast in plaats van uit het plan te komen.
  const VAST: Record<string, string> = {
    plan: 'true', // altijd nodig
    registry: 'true', // altijd nodig: zonder register kent de hostingbackend een nieuwe site niet
    // Draait altijd: hij rekent het plan zelf uit en wacht dus niet op `plan`.
    // Vindt het plan geen test nodig, dan slaat hij zijn stappen over.
    test: 'true',
    voorraad: 'false', // vult alleen de cache; cross-links oordeelt
  };

  const jobs = [...workflow.slice(workflow.indexOf('\njobs:\n')).matchAll(/^ {2}([a-z-]+):$/gm)]
    .map((m) => m[1])
    .filter((naam) => naam !== 'build-klaar');

  /** De plan-uitvoer die een job aanzet, uit zijn `if:` (ook over meer regels). */
  function aanzetter(naam: string): string | undefined {
    const blok = job(naam);
    const als = blok.match(/^ {4}if: [\s\S]*?(?=\n {4}[a-z-]+:)/m)?.[0] ?? '';
    return als.match(/needs\.plan\.outputs\.([a-z]+) == 'true'/)?.[1];
  }

  const klaar = job('build-klaar');
  const needs = klaar.match(/^ {4}needs: \[(.+)\]$/m)?.[1].split(', ') ?? [];
  const env = Object.fromEntries(
    [...klaar.matchAll(/^ {10}([A-Z_]+): \$\{\{ (.+) \}\}$/gm)].map((m) => [m[1], m[2]]),
  );
  const oordelen = Object.fromEntries(
    [...klaar.matchAll(/^ {10}oordeel ([a-z-]+) "\$([A-Z_]+)" (\S+)$/gm)].map((m) => [
      m[1],
      { resultaat: m[2], nodig: m[3] },
    ]),
  );

  it('vindt de jobs, ook de blokrunners', () => {
    expect(jobs).toEqual(
      expect.arrayContaining([
        'plan',
        'test',
        'build',
        'publiceer',
        'cross-links',
        'fullstack',
        'blokken',
      ]),
    );
  });

  it('telt elke job mee, behalve met een reden', () => {
    const vergeten = jobs.filter((naam) => !(naam in TELT_NIET) && !needs.includes(naam));
    expect(vergeten).toEqual([]);
    for (const naam of Object.keys(TELT_NIET)) expect(needs, naam).not.toContain(naam);
  });

  it.each(jobs.filter((naam) => !(naam in TELT_NIET)))(
    '%s: oordeel op zijn eigen resultaat, en overgeslagen alleen als het plan hem niet nodig vond',
    (naam) => {
      const oordeel = oordelen[naam];
      expect(oordeel, `oordeel ${naam} in build-klaar`).toBeDefined();
      expect(env[oordeel.resultaat]).toBe(`needs.${naam}.result`);
      if (naam in VAST) {
        expect(oordeel.nodig).toBe(VAST[naam]);
        return;
      }
      const uitvoer = aanzetter(naam);
      expect(uitvoer, `${naam} hangt aan een plan-uitvoer`).toBeDefined();
      const nodig = oordeel.nodig.match(/^"\$([A-Z_]+)"$/)?.[1] ?? '';
      expect(env[nodig], naam).toBe(`needs.plan.outputs.${uitvoer}`);
    },
  );
});

// In een volle run willen na `plan` zestien builds en de lange jobs een
// runner, en GitHub geeft er twintig tegelijk. Met `tekst` erbij waren het er
// eenentwintig: één build wachtte een halve minuut (in twee runs die van home
// en die van ide, 35 en 32 s), en op de hele build-matrix wachten cross-links,
// de rooktests en het meten van de schermen. `tekst` telt niet mee voor de
// check `build` en wacht daarom zelf, op de builds.
describe('de eerste golf van een volle run past op de runners', () => {
  const kop = (naam: string) => job(naam).slice(0, job(naam).indexOf('\n    steps:'));
  const jobs = [
    ...workflow.slice(workflow.indexOf('\njobs:\n')).matchAll(/^ {2}([a-z-]+):$/gm),
  ].map((m) => m[1]);

  it('tekst wacht op de builds, en draait ook als er geen build nodig was of een build rood is', () => {
    const tekst = kop('tekst');
    expect(tekst).toMatch(/^ {4}needs: \[plan, build\]$/m);
    expect(tekst).toMatch(
      /^ {4}if: >-\n {6}!cancelled\(\) && needs\.plan\.outputs\.tekst == 'true'$/m,
    );
  });

  // De korte jobs van `voorraad` (een ongewijzigde cursus uit de cache)
  // startten allemaal tegelijk, kregen eerst een runner, en dan wachtte het
  // meten. Het plan zegt nu hoeveel er tegelijk mogen (voorraadTegelijk in
  // wijzigingen.js); zonder die regel in de workflow doet het getal niets.
  it('voorraad draait niet meer tegelijk dan het plan zegt', () => {
    const voorraad = kop('voorraad');
    expect(voorraad).toMatch(
      /^ {6}max-parallel: \$\{\{ fromJSON\(needs\.plan\.outputs\.tegelijk\) \}\}$/m,
    );
    expect(kop('plan')).toMatch(/^ {6}tegelijk: \$\{\{ steps\.plan\.outputs\.tegelijk \}\}$/m);
  });

  // Komt hier een job bij, dan wacht er in een volle run weer een build op
  // een runner. Laat hem dan op iets wachten, of tel hem bij LANGE_JOBS in
  // wijzigingen.js (dan meet een run met een paar cursussen minder snel
  // direct).
  it('wat meteen na plan een runner lang bezet houdt, zijn de lange jobs', () => {
    // Kort, en klaar voordat de golf begint.
    const KORT = ['plan', 'registry'];
    // Een matrix: in een volle run de builds zelf, of leeg.
    const MATRIX = ['build', 'voorraad', 'schermen-direct'];
    const meteen = jobs.filter((naam) => {
      const needs = kop(naam).match(/^ {4}needs: (.+)$/m)?.[1];
      return needs === undefined || needs === 'plan';
    });
    const lang = meteen.filter((naam) => !KORT.includes(naam) && !MATRIX.includes(naam));
    expect(lang.sort()).toEqual(['blokken', 'checks', 'fullstack', 'test']);
    expect(lang).toHaveLength(LANGE_JOBS);
    for (const naam of MATRIX) expect(meteen, naam).toContain(naam);
  });
});

// De job `test` wachtte op `plan` (een kwartminuut: de job zelf en het
// opstarten van de volgende), en bij een wijziging in één cursus zijn het de
// tests waar `publiceer` en de check `build` op wachten. Hij rekent het plan
// nu zelf uit. Dat is alleen goed als beide jobs hetzelfde plan krijgen:
// dezelfde stap, met dezelfde omgeving en dezelfde geschiedenis.
describe('test rekent het plan zelf uit, zoals plan', () => {
  const planStap = (naam: string) =>
    job(naam).match(/\n {6}- name: Plan\n {8}id: plan\n[\s\S]*?(?=\n\n|\n {6}- )/)?.[0] ?? '';
  const omgeving = (stap: string) =>
    stap.slice(stap.indexOf('        env:'), stap.indexOf('        run:'));

  it('test wacht niet op plan en heeft geen eigen voorwaarde', () => {
    const kop = job('test').slice(0, job('test').indexOf('\n    steps:'));
    expect(kop).not.toMatch(/^ {4}needs:/m);
    expect(kop).not.toMatch(/^ {4}if:/m);
  });

  it('dezelfde stap met dezelfde omgeving, in test zonder samenvatting', () => {
    expect(`${planStap('plan')}\n`).toContain('run: node scripts/wijzigingen.mjs plan --ci\n');
    expect(`${planStap('test')}\n`).toContain(
      'run: node scripts/wijzigingen.mjs plan --ci --stil\n',
    );
    expect(omgeving(planStap('plan'))).toMatch(
      /EVENT:[\s\S]*VOLLEDIG:[\s\S]*BASE:[\s\S]*BASE_GEKOZEN:/,
    );
    expect(omgeving(planStap('test'))).toBe(omgeving(planStap('plan')));
  });

  it('beide halen de geschiedenis op, zonder blobs', () => {
    for (const naam of ['plan', 'test']) {
      const blok = job(naam);
      const checkout = blok.slice(blok.indexOf('- uses: actions/checkout@'));
      expect(checkout.slice(0, checkout.indexOf('\n\n')), naam).toMatch(
        /with:\n {10}fetch-depth: 0\n {10}filter: blob:none/,
      );
    }
  });

  it('test leest zijn eigen plan, niet het artifact van plan', () => {
    const blok = job('test');
    expect(blok).not.toContain('name: wijzigingen');
    // Het plan staat vóór de eerste stap die changed.json leest.
    expect(blok.indexOf('id: plan')).toBeLessThan(blok.indexOf('changed.json'));
    expect(blok.indexOf('id: plan')).toBeGreaterThan(-1);
  });

  it('elke stap die test, hangt aan het eigen plan', () => {
    const stappen = job('test')
      .split('\n      - ')
      .filter((stap) => /vitest|unittest|test:dekking/.test(stap.replace(/^ *#.*$/gm, '')));
    // De tests, de volgorde-controle van de nacht, de blokrunners en de dekking.
    expect(stappen.length).toBe(4);
    for (const stap of stappen)
      expect(stap, stap.split('\n')[0]).toContain("if: steps.plan.outputs.test == 'true'");
  });
});

// Vijf blokrunners draaien samen in de job `blokken`, de rest heeft een eigen
// job. Een runner die nergens draait, valt niet op: zijn job is er gewoon
// niet. Daarom moet elke runner uit RUNNERS een plek hebben.
describe('elke blokrunner draait ergens', () => {
  const blokken = job('blokken');
  const inBlokken = Object.keys(RUNNERS).filter((naam: string) => !EIGEN_JOB.includes(naam));
  const lus = blokken.match(/for naam in ([a-z ]+); do/)?.[1].split(' ') ?? [];

  it('een runner met een eigen job heeft die job', () => {
    for (const naam of EIGEN_JOB) {
      expect(job(naam)).toMatch(new RegExp(`if: needs\\.plan\\.outputs\\.${naam} == 'true'`));
    }
  });

  it.each(inBlokken)('%s: vlag uit het plan, een functie en een plek in de lus', (naam) => {
    expect(blokken).toContain(`BLOK_${naam.toUpperCase()}: \${{ needs.plan.outputs.${naam} }}`);
    expect(blokken).toMatch(new RegExp(`^ {10}${naam}_\\(\\) \\{$`, 'm'));
    expect(lus).toContain(naam);
  });

  it('de lus kent geen runner die niet in RUNNERS staat', () => {
    expect([...lus].sort()).toEqual([...inBlokken].sort());
  });

  it('blokken draait als één van zijn runners nodig is, en niet voor fullstack alleen', () => {
    const met = (aan: string[]) => ({
      runners: Object.fromEntries(
        Object.keys(RUNNERS).map((n: string) => [n, { draaien: aan.includes(n), alles: false }]),
      ),
    });
    expect(blokkenNodig(met([]))).toBe(false);
    expect(blokkenNodig(met(['fullstack']))).toBe(false);
    for (const naam of inBlokken) expect(blokkenNodig(met([naam])), naam).toBe(true);
  });
});
