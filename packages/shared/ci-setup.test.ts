import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Hoe build.yml Node en pnpm opzet. De stappen van een job worden als tekst
// gelezen, zonder YAML-parser, net als in ci-poort.test.ts.

type Stap = { tekst: string; name: string; uses: string; if: string };

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(import.meta.url);

const workflow = readFileSync(
  new URL('../../.github/workflows/build.yml', import.meta.url),
  'utf8',
);

/** De stappen van een job, als tekst, met naam, uses en if eruit gelezen. */
function stappen(job: string): Stap[] {
  const begin = workflow.indexOf(`\n  ${job}:\n`);
  expect(begin, `job ${job} in build.yml`).toBeGreaterThan(-1);
  const rest = workflow.slice(begin + job.length + 4);
  const eind = rest.search(/\n {2}[a-z-]+:\n/);
  const blok = eind === -1 ? rest : rest.slice(0, eind);
  return blok
    .split('\n      - ')
    .slice(1)
    .map((tekst) => ({
      tekst,
      name: tekst.match(/^(?:\s*)name: (.+)$/m)?.[1] ?? '',
      uses: tekst.match(/^(?:\s*)uses: (.+)$/m)?.[1] ?? '',
      if: tekst.match(/^\s*if: (.+)$/m)?.[1] ?? '',
    }));
}

const plek = (lijst: Stap[], deel: string) =>
  lijst.findIndex((s) => (s.name || s.uses).includes(deel));

// Een bundler-cache tussen runs maakte webpack sneller, maar zag een gewijzigde
// remark-plugin niet (0 van 248 pagina's opnieuw gebouwd). Rspack bouwt koud
// sneller dan webpack warm, en elke koude build is byte voor byte gelijk.
describe('geen bundler-cache tussen runs', () => {
  it('build.yml bewaart node_modules/.cache en .docusaurus niet', () => {
    expect(workflow).not.toContain('node_modules/.cache');
    expect(workflow).not.toContain('.docusaurus');
    expect(workflow).not.toMatch(/actions: write/);
  });
});

// Elke job zette Node en pnpm zelf op (pnpm/action-setup kostte 4 tot 8 s);
// nu doet .github/actions/node-pnpm dat, met pnpm via corepack. Een
// site-build installeert alleen zijn eigen site.
describe('Node en pnpm via .github/actions/node-pnpm', () => {
  const actie = readFileSync(
    new URL('../../.github/actions/node-pnpm/action.yml', import.meta.url),
    'utf8',
  );

  it('geen job zet pnpm of de store-cache nog zelf op', () => {
    expect(workflow).not.toContain('pnpm/action-setup');
    expect(workflow).not.toContain('cache: pnpm');
    // setup-node alleen in de gedeelde actie.
    expect(workflow).not.toContain('actions/setup-node');
  });

  it('elke job die pnpm gebruikt, haalt de actie op met pnpm aan', () => {
    for (const naam of [
      'plan',
      'test',
      'fullstack',
      'blokken',
      'tekst',
      'checks',
      'build',
      'voorraad',
    ]) {
      const s = stappen(naam);
      const eerste = s.findIndex((stap) => stap.uses === './.github/actions/node-pnpm');
      expect(eerste, naam).toBeGreaterThan(-1);
      expect(s[eerste].tekst, naam).not.toContain("pnpm: 'false'");
    }
  });

  it('de actie: corepack zonder vraag, de store zelf, setup-node zonder eigen cache', () => {
    expect(actie).toContain('package-manager-cache: false');
    expect(actie).toContain('corepack enable');
    expect(actie).toContain("COREPACK_ENABLE_DOWNLOAD_PROMPT: '0'");
    expect(actie).toMatch(
      /key: pnpm-store-\$\{\{ runner\.os \}\}-\$\{\{ hashFiles\('\.nvmrc'\) \}\}-\$\{\{ hashFiles\('pnpm-lock\.yaml'\) \}\}/,
    );
  });

  // Een install van één site heeft maar een deel van de pnpm-store nodig.
  // Haalt hij de store op, dan kost dat meer dan downloaden (8 s tegen 7 s in
  // CI), en bewaart hij hem als eerste, dan krijgt elke job daarna een halve
  // store: bij een treffer op de sleutel bewaart actions/cache niets meer.
  // site-hash.mjs telt .nvmrc mee in de sleutel van een gebouwde site. CI
  // gebruikte Node 22 uit de action terwijl .nvmrc 20 zei: een andere Node
  // veranderde die sleutel dan niet, en voorraad gaf oude builds door.
  it('Node komt uit .nvmrc, het bestand dat site-hash meetelt', () => {
    expect(actie).toContain('node-version-file: .nvmrc');
    expect(actie).not.toMatch(/^\s*node-version:/m);
    expect(workflow).not.toMatch(/node-version/);
    const nvmrc = readFileSync(join(ROOT, '.nvmrc'), 'utf8').trim();
    expect(nvmrc).toMatch(/^\d+$/);
    expect(Number(nvmrc)).toBeGreaterThanOrEqual(22);
  });

  it('een install van één site haalt de pnpm-store niet op en bewaart hem niet', () => {
    const storeStappen = actie
      .split('\n    - ')
      .filter((stap) => /pnpm store path|actions\/cache@/.test(stap));
    expect(storeStappen).toHaveLength(2);
    for (const stap of storeStappen) expect(stap).toContain("inputs.map == ''");

    for (const naam of ['build', 'voorraad']) {
      for (const stap of stappen(naam)) {
        if (stap.uses !== './.github/actions/node-pnpm') continue;
        const eigenInstall = !/^\s*map: /m.test(stap.tekst);
        if (eigenInstall) expect(stap.tekst, naam).toContain("store: 'false'");
      }
    }
  });

  // Eerst stond er --filter "./<map>...". Voor pnpm is dat alleen de map,
  // zonder de workspace-packages ervan: elke site-build viel om op de letters
  // van packages/shared. Daarom laat deze test pnpm zelf kiezen.
  it('een site-build installeert de site en elk workspace-package dat hij gebruikt', () => {
    const s = stappen('build');
    const install = s[plek(s, 'Install dependencies')].tekst;
    expect(install).toContain('MAP: ${{ steps.map.outputs.dir }}');
    const inBuild = install.match(/pnpm install --frozen-lockfile --filter "([^"]+)"/)?.[1];
    const inActie = actie.match(/pnpm install --frozen-lockfile --filter "([^"]+)"/)?.[1];
    expect(inBuild).toBe('{./$MAP}...');
    expect(inActie).toBe(inBuild);
    const v = stappen('voorraad');
    expect(v[plek(v, 'Install dependencies')].tekst).toContain('map: ${{ steps.map.outputs.dir }}');

    for (const id of ['python', 'ctf', 'fullstack', 'home']) {
      const map = execFileSync('node', ['scripts/sites-json.mjs', id], {
        cwd: ROOT,
        encoding: 'utf8',
      }).trim();
      const filter = (inBuild ?? '').replace('$MAP', map);
      const gekozen = JSON.parse(
        execFileSync('pnpm', ['list', '--json', '--depth', '-1', '--filter', filter], {
          cwd: ROOT,
          encoding: 'utf8',
        }),
      ).map((p: { name: string }) => p.name);
      const pakket = JSON.parse(readFileSync(join(ROOT, map, 'package.json'), 'utf8'));
      const workspace = Object.entries({ ...pakket.dependencies, ...pakket.devDependencies })
        .filter(([, versie]) => String(versie).startsWith('workspace:'))
        .map(([naam]) => naam);
      expect(workspace, id).toContain('@coderius/shared');
      for (const naam of [pakket.name, ...workspace]) expect(gekozen, id).toContain(naam);
    }
  }, 30_000);
});

// Elke site-build in CI krijgt zijn .gz en .br (scripts/comprimeer.mjs) vóór
// hij de cache in gaat of als artifact de deur uit. De cache heeft één sleutel
// per site-hash, en wie hem ook vult (de job `build`, `voorraad` of
// `browser`): de inhoud moet dezelfde zijn. Eerst comprimeerde `voorraad`
// niet, en kon `browser` een build zonder .br uit de cache halen; de rooktest
// sloeg de controle dan stil over.
describe('comprimeren na elke site-build', () => {
  const jobs = [...workflow.matchAll(/^ {2}([a-z-]+):$/gm)].map((m) => m[1]);
  const bouwt = (s: Stap) => /pnpm --filter "[^"]+" build/.test(s.tekst);

  // Meet alleen: de build gaat nergens heen (geen cache, geen artifact), dus
  // comprimeren kost hier alleen tijd, in de job die er het kortst over moet
  // doen.
  const MEET_ALLEEN = ['schermen-direct'];

  it('er zijn zulke jobs', () => {
    expect(jobs.filter((job) => stappen(job).some(bouwt)).sort()).toEqual([
      'browser',
      'build',
      'schermen',
      'schermen-direct',
      'terminal',
      'voorraad',
    ]);
  });

  it('een job die niet comprimeert, bewaart of uploadt zijn build niet', () => {
    for (const job of MEET_ALLEEN) {
      const v = stappen(job);
      expect(v.some(bouwt), job).toBe(true);
      // Het merkje van een groene meting mag hij wel bewaren: dat is een
      // regel tekst in een eigen map, niet de build.
      const bewaart = v.filter((s) => /actions\/(cache\/save|cache|upload-artifact)@/.test(s.uses));
      expect(
        bewaart.filter((s) => !/^\s+path: \.schermen-gemeten$/m.test(s.tekst)),
        job,
      ).toEqual([]);
      for (const s of bewaart) expect(s.tekst, job).not.toContain('/build');
      expect(
        v.some((s) => s.tekst.includes('scripts/comprimeer.mjs')),
        job,
      ).toBe(false);
    }
  });

  it('comprimeert na de build, en vóór de cache en de upload', () => {
    const fout: string[] = [];
    for (const job of jobs) {
      if (MEET_ALLEEN.includes(job)) continue;
      const v = stappen(job);
      const build = v.findIndex(bouwt);
      if (build === -1) continue;
      const comprimeer = v.findIndex(
        (s, i) => i >= build && s.tekst.includes('scripts/comprimeer.mjs'),
      );
      const weg = v.findIndex(
        (s, i) => i > build && /actions\/(cache\/save|upload-artifact)@/.test(s.uses),
      );
      if (comprimeer === -1) fout.push(`${job}: geen comprimeer.mjs na de build`);
      else if (weg !== -1 && weg < comprimeer)
        fout.push(`${job}: de build gaat weg vóór het comprimeren`);
    }
    expect(fout).toEqual([]);
  });

  it('de rooktest eist de .br', () => {
    const v = stappen('browser');
    expect(v[plek(v, 'De speeltuin in Chromium')].tekst).toContain('--eis-compressie');
  });

  it('een job die Chromium installeert, draait op een vaste Ubuntu', () => {
    // Playwright installeert Chromium alleen op de Ubuntu-versies die het
    // kent. Toen ubuntu-latest naar 26.04 ging, faalde de job browser op
    // "Playwright does not support chromium on ubuntu26.04-x64".
    const jobs = workflow.split(/\n {2}(?=[a-z-]+:\n)/).slice(1);
    const fout = jobs
      .filter((blok) => blok.includes('playwright install'))
      .filter((blok) => !/^ {4}runs-on: ubuntu-\d{2}\.\d{2}$/m.test(blok))
      .map((blok) => blok.slice(0, blok.indexOf(':')));
    expect(fout).toEqual([]);
  });

  it('Chromium installeren heeft een grens en één herkansing, en de job ook', () => {
    // Op één runner bleef `playwright install` een half uur staan (PR 217).
    // Een workflow zonder grens wacht dan zes uur, en de verplichte check
    // `build` wacht mee.
    const jobs = workflow
      .split(/\n {2}(?=[a-z-]+:\n)/)
      .slice(1)
      .filter((blok) => blok.includes('playwright install'));
    expect(jobs.map((blok) => blok.slice(0, blok.indexOf(':')))).toEqual([
      'browser',
      'terminal',
      'schermen',
      'schermen-direct',
    ]);
    for (const blok of jobs) {
      const naam = blok.slice(0, blok.indexOf(':'));
      const regels = blok.split('\n').filter((r) => r.includes('playwright install '));
      expect(regels, naam).toHaveLength(2);
      for (const regel of regels)
        expect(regel, naam).toMatch(/^\s+timeout \d+ pnpm exec playwright/);
      expect(regels[0], naam).toMatch(/\|\|$/);
      expect(blok, naam).toMatch(/^ {4}timeout-minutes: \d+$/m);
    }
  });

  it('Chromium komt zonder de pakketten van apt, tenzij hij zonder niet start', () => {
    // `--with-deps` draaide in elke job met Chromium dertig seconden apt, en
    // installeerde alleen negen pakketten lettertypen: de bibliotheken staan
    // al op het image van ubuntu-24.04, en de lessen hebben hun eigen
    // lettertypen. In een brede run zijn dat twintig jobs waar de check
    // `build` op wacht. Het image kan veranderen zonder aankondiging (zoals
    // de git van de runner deed): start Chromium niet, dan komen de
    // pakketten er alsnog bij, ook met een grens.
    const jobs = workflow
      .split(/\n {2}(?=[a-z-]+:\n)/)
      .slice(1)
      .filter((blok) => blok.includes('playwright install'));
    for (const blok of jobs) {
      const naam = blok.slice(0, blok.indexOf(':'));
      const stap = blok.slice(blok.indexOf('- name: Chromium'));
      const regels = stap.slice(0, stap.indexOf('\n\n')).split('\n');
      expect(regels.filter((r) => /^\s+(timeout|node) /.test(r)).join('\n'), naam).not.toContain(
        '--with-deps',
      );
      const start = regels.findIndex((r) => /^\s+node -e .*chromium\.launch\(/.test(r));
      expect(start, naam).toBeGreaterThan(-1);
      // Dezelfde Chromium als het meetscript start.
      expect(regels[start], naam).toContain("channel: 'chromium'");
      // En een lettertype voor de losse tekens uit de lessen (▶): zonder
      // wordt zo'n teken een blokje van een andere breedte, en dan meet de
      // job iets anders dan er op een schoolcomputer staat.
      expect(regels[start], naam).toContain("fc-list ':charset=25b6'");
      expect(regels[start], naam).toMatch(/\|\|$/);
      expect(regels[start + 1], naam).toMatch(
        /^\s+timeout \d+ pnpm exec playwright install-deps chromium$/,
      );
    }
  });
});

// Een job die een gebouwde site in Chromium opent, krijgt de build van deze
// run als die site gebouwd is, en anders uit de cache van een eerdere build
// (de sleutel van scripts/site-hash.mjs, dezelfde als in `build`), en anders
// bouwt hij hem zelf. De job `schermen` haalde eerst alleen het artifact op:
// met alleen het meetscript gewijzigd was er geen, en viel de job weg.
describe('een site in de browser: artifact, cache of zelf bouwen', () => {
  const sleutel = (site: string) =>
    `site-\${{ runner.os }}-${site}-$(node scripts/site-hash.mjs ${site})`;
  const s = stappen('build');
  const inBuild = s[plek(s, 'Map en cache-sleutel')].tekst;

  it.each([
    ['browser', 'python'],
    ['terminal', 'linux'],
    ['schermen', '${{ matrix.site }}'],
  ])('%s', (job, site) => {
    const v = stappen(job);
    expect(inBuild).toContain(sleutel('${{ matrix.site }}'));
    const map = plek(v, 'Map en cache-sleutel');
    expect(map, `${job}: de sleutel`).toBeGreaterThan(-1);
    expect(v[map].tekst).toContain(sleutel(site));
    const artifact = v.findIndex(
      (st) => st.uses.startsWith('actions/download-artifact@') && st.tekst.includes('-gebouwd'),
    );
    const cache = v.findIndex((st) => st.uses.startsWith('actions/cache/restore@'));
    const build = v.findIndex((st) => /pnpm --filter "[^"]+" build/.test(st.tekst));
    expect(artifact, `${job}: het artifact`).toBeGreaterThan(map);
    expect(v[artifact].if).toBe("env.GEBOUWD == 'true'");
    expect(cache, `${job}: de cache`).toBeGreaterThan(artifact);
    expect(v[cache].if).toBe("env.GEBOUWD != 'true'");
    expect(v[cache].tekst).toContain('key: ${{ steps.map.outputs.sleutel }}');
    expect(build, `${job}: zelf bouwen`).toBeGreaterThan(cache);
    expect(v[build].if).toBe("env.GEBOUWD != 'true' && steps.cache.outputs.cache-hit != 'true'");
    // GEBOUWD: staat de site in de lijst die de job build bouwt?
    const begin = workflow.indexOf(`\n  ${job}:\n`);
    const kop = workflow.slice(begin, workflow.indexOf('\n    steps:\n', begin));
    expect(kop).toContain(
      `GEBOUWD: \${{ contains(fromJSON(needs.plan.outputs.sites), ${site.startsWith('$') ? 'matrix.site' : `'${site}'`}) }}`,
    );
  });
});

// De jobs die een site in Chromium openen, hebben Playwright nodig en de
// gebouwde site: niets uit de node_modules van de sites. Eerst installeerden
// ze de hele workspace, 14 tot 22 seconden per job, en op de delen van
// `schermen` wacht de check `build`. Bouwt zo'n job de site zelf (geen
// artifact en niets in de cache), dan installeert hij die site eerst.
describe('een job met Chromium installeert alleen de root', () => {
  it.each(['browser', 'terminal', 'schermen', 'schermen-direct'])('%s', (job) => {
    const v = stappen(job);
    const setup = v.find((stap) => stap.uses === './.github/actions/node-pnpm');
    expect(setup?.tekst, job).toMatch(/^ {10}map: \.$/m);
    const build = v.find((stap) => /pnpm --filter "[^"]+" build/.test(stap.tekst));
    expect(build?.tekst, job).toMatch(
      /pnpm install --frozen-lockfile --filter "\{\.\/\$\{\{ steps\.map\.outputs\.dir \}\}\}\.\.\."\n\s+pnpm --filter "[^"]+" build/,
    );
  });

  it('de root is alleen de root, met Playwright erin', () => {
    // `map: .` wordt in de actie --filter "{./.}...".
    const gekozen = JSON.parse(
      execFileSync('pnpm', ['list', '--json', '--depth', '-1', '--filter', '{./.}...'], {
        cwd: ROOT,
        encoding: 'utf8',
      }),
    ).map((p: { name: string }) => p.name);
    expect(gekozen).toEqual(['coderius-docs']);
    const root = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect({ ...root.dependencies, ...root.devDependencies }).toHaveProperty('playwright');
  }, 30_000);
});

// De git waartegen de git-simulator wordt gelegd (echte-git.test.ts). Zijn
// cache kende het image niet: na de overstap van ubuntu-latest naar een
// nieuwe Ubuntu kwam er een git uit die tegen de bibliotheken van de oude
// gelinkt was. En actions/cache bewaart pas aan het eind van een geslaagde
// job, dus na een rode test bouwde elke run de git opnieuw.
describe('de eigen git van de job test', () => {
  const v = stappen('test');
  const begin = workflow.indexOf('\n  test:\n');
  const kop = workflow.slice(begin, workflow.indexOf('\n    steps:\n', begin));

  it('zet GIT_VERSIE voor de hele job, zodat de test hem ziet', () => {
    expect(kop).toMatch(/^ {4}env:\n(?: {6}#.*\n)* {6}GIT_VERSIE: '\d+\.\d+\.\d+'$/m);
    const test = v[plek(v, 'Test (nakijker')];
    expect(test.tekst).not.toMatch(/GIT_VERSIE:/);
  });

  it('de cache-sleutel noemt het image, niet zijn wekelijkse versie', () => {
    const sleutel = v[plek(v, 'Cache-sleutel van git')];
    expect(sleutel.tekst).toContain(
      'echo "sleutel=git-${RUNNER_OS}-${ImageOS}-${GIT_VERSIE}" >> "$GITHUB_OUTPUT"',
    );
    expect(sleutel.tekst.match(/^\s*run: .*$/m)?.[0]).not.toContain('ImageVersion');
  });

  it('haalt op met cache/restore en bewaart meteen na het bouwen met cache/save', () => {
    const ophalen = plek(v, 'uit de cache');
    const bouwen = plek(v, 'bouwen (niet in de cache)');
    const bewaren = v.findIndex((st) => / in de cache$/.test(st.name) && !st.name.includes('niet'));
    // De versie zelf staat hier niet: Dependabot hoogt hem op
    // (.github/dependabot.yml). Ophalen en bewaren horen wel bij dezelfde.
    const versie = v[ophalen].uses.match(/^actions\/cache\/restore@(v\d+)$/)?.[1];
    expect(versie, v[ophalen].uses).toBeDefined();
    expect(v[ophalen].tekst).toContain('key: ${{ steps.git-sleutel.outputs.sleutel }}');
    expect(bouwen).toBe(ophalen + 1);
    expect(bewaren).toBe(bouwen + 1);
    expect(v[bewaren].uses).toBe(`actions/cache/save@${versie}`);
    expect(v[bewaren].if).toBe("steps.git-cache.outputs.cache-hit != 'true'");
    expect(v[bewaren].tekst).toContain('key: ${{ steps.git-sleutel.outputs.sleutel }}');
    expect(v[bewaren].tekst).toContain('path: ~/git-vast');
    expect(
      v.filter((st) => st.uses.startsWith('actions/cache@') && st.tekst.includes('git-vast')),
    ).toEqual([]);
  });
});

// Een hele cursus op één runner meten kostte tot zestien minuten. Het plan
// verdeelt hem in delen (schermenMatrix in wijzigingen.js); zonder `--deel`
// zou elke runner van de matrix toch de hele cursus meten.
describe('de job schermen meet in delen', () => {
  const begin = workflow.indexOf('\n  schermen:\n');
  const job = workflow.slice(begin, workflow.indexOf('\n    steps:\n', begin));

  it('de matrix komt uit het plan, met site, deel en delen', () => {
    expect(job).toContain('include: ${{ fromJSON(needs.plan.outputs.schermen) }}');
    expect(job).toContain('${{ matrix.deel }}/${{ matrix.delen }}');
  });

  it('een cursus uit de cache bouwt voorraad één keer, niet elk deel', () => {
    expect(job).toMatch(/needs: \[plan, build, voorraad\]/);
    const voorraad = workflow.slice(workflow.indexOf('\n  voorraad:\n'));
    expect(voorraad.slice(0, 700)).toContain('fromJSON(needs.plan.outputs.voorraad)');
  });

  it('het meetscript krijgt zijn deel', () => {
    const v = stappen('schermen');
    expect(v[plek(v, 'De schermen van')].tekst).toContain(
      '--deel=${{ matrix.deel }}/${{ matrix.delen }}',
    );
  });
});

// Bij een wijziging in één cursus wachtte de meting op de job `build` en op
// een tweede runner: het meten begon na anderhalve minuut, en de check `build`
// was er na ruim twee. `schermen-direct` start meteen na `plan` en bouwt de
// cursus zelf. Het plan kiest één van de twee jobs (schermenDirect); meten ze
// allebei, dan is er iets dubbel, en meet geen van beide, dan is de check
// groen zonder meting.
describe('de job schermen-direct meet zonder op build te wachten', () => {
  const kop = (job: string) => {
    const begin = workflow.indexOf(`\n  ${job}:\n`);
    return workflow.slice(begin, workflow.indexOf('\n    steps:\n', begin));
  };

  it('wacht alleen op het plan, en draait als het plan direct kiest', () => {
    expect(kop('schermen-direct')).toMatch(/^ {4}needs: plan$/m);
    expect(kop('schermen-direct')).toMatch(/^ {4}if: needs\.plan\.outputs\.direct == 'true'$/m);
    expect(kop('schermen')).toContain("needs.plan.outputs.meten == 'true'");
    expect(kop('schermen-direct')).toContain(
      'include: ${{ fromJSON(needs.plan.outputs.schermen) }}',
    );
  });

  it('het plan zet nooit allebei aan', () => {
    const script = readFileSync(new URL('../../scripts/wijzigingen.mjs', import.meta.url), 'utf8');
    expect(script).toMatch(/meten: p\.schermen\.sites\.length > 0 && !direct,\n\s+direct,/);
  });

  it('dezelfde stappen als schermen, op het artifact en het comprimeren na', () => {
    const gewoon = stappen('schermen');
    const direct = stappen('schermen-direct');
    const zonder = (tekst: string) =>
      tekst
        .split('\n')
        .filter((regel) => !/^\s*#/.test(regel))
        .join('\n')
        .trim();
    for (const naam of [
      'actions/checkout@',
      'Node, pnpm en dependencies',
      'Map en cache-sleutel',
      'De vingerafdruk van de build',
      'Al groen gemeten?',
      'Overgeslagen',
      'Chromium',
      'De schermen van',
      'Het merkje van deze meting',
      'Het merkje bewaren',
    ]) {
      const a = gewoon[plek(gewoon, naam)];
      const b = direct[plek(direct, naam)];
      expect(b, naam).toBeDefined();
      expect(zonder(b.tekst), naam).toBe(zonder(a.tekst));
    }
    // Het plan komt van de job plan: de enige job waar hij op wacht.
    expect(direct.some((s) => s.tekst.includes('name: wijzigingen'))).toBe(true);
    // Geen artifact van de job build: daar wacht hij juist niet op.
    expect(direct.some((s) => s.tekst.includes('-gebouwd'))).toBe(false);
    expect(direct[plek(direct, 'Uit de cache')].tekst).toContain(
      'key: ${{ steps.map.outputs.sleutel }}',
    );
    expect(direct[plek(direct, 'Build ')].if).toBe("steps.cache.outputs.cache-hit != 'true'");
  });
});

// Een wijziging in de workflow, de planner of een test bouwt elke cursus
// byte voor byte gelijk aan de vorige keer, en mat daarna elk scherm opnieuw:
// twintig runners, samen ruim een half uur. Een deel dat groen was, bewaart
// daarom een merkje onder de vingerafdruk van de build en de meter
// (build-hash.js), en een volgende run met dezelfde vingerafdruk meet niet
// opnieuw. Wat hier mis kan gaan, is stil: een merkje na een rode of halve
// meting, of een meting die wordt overgeslagen waar hij niet mocht.
describe('een build die al groen gemeten is, wordt niet opnieuw gemeten', () => {
  const JOBS = ['schermen', 'schermen-direct'];
  const stap = (job: string, naam: string) => {
    const lijst = stappen(job);
    const i = plek(lijst, naam);
    expect(i, `${job}: ${naam}`).toBeGreaterThan(-1);
    return { i, ...lijst[i] };
  };
  const GEEN_TREFFER = "steps.merkje.outputs.cache-hit != 'true'";
  const METEN = `${GEEN_TREFFER} || env.ALTIJD_METEN == 'true'`;
  const HEEL = "steps.gemeten.outputs.heel == 'true'";

  it.each(JOBS)('%s: de vingerafdruk komt van de build die er staat, vóór het meten', (job) => {
    const lijst = stappen(job);
    // De laatste stap die de build neerzet: het artifact, de cache of de build zelf.
    const laatsteBuild = lijst
      .map((s) => /\/build(?!-hash)/.test(s.tekst) || /pnpm --filter "[^"]+" build/.test(s.tekst))
      .lastIndexOf(true);
    expect(laatsteBuild).toBeGreaterThan(-1);
    const plan = lijst.findIndex((s) => s.tekst.includes('name: wijzigingen'));
    const afdruk = stap(job, 'De vingerafdruk van de build');
    expect(afdruk.i).toBeGreaterThan(laatsteBuild);
    expect(afdruk.i).toBeGreaterThan(plan);
    expect(afdruk.tekst).toMatch(/^\s+id: gemeten$/m);
    // Dezelfde cursus, hetzelfde plan en hetzelfde deel als de meting.
    const meten = stap(job, 'De schermen van');
    const args = (tekst: string) =>
      tekst.match(/\.mjs (.+ --deel=\$\{\{ matrix\.deel \}\}\/\$\{\{ matrix\.delen \}\})/)?.[1];
    expect(args(afdruk.tekst)).toBe(
      '${{ matrix.site }} --bronnen=changed.json --deel=${{ matrix.deel }}/${{ matrix.delen }}',
    );
    expect(args(afdruk.tekst)).toBe(args(meten.tekst));
    expect(afdruk.tekst).toContain('node scripts/build-hash.mjs ');
    expect(afdruk.tekst).toContain('>> "$GITHUB_OUTPUT"');
    expect(afdruk.if).toBe('');
  });

  it.each(JOBS)('%s: opzoeken zonder iets terug te zetten, alleen bij een hele cursus', (job) => {
    const zoek = stap(job, 'Al groen gemeten?');
    expect(zoek.i).toBe(stap(job, 'De vingerafdruk van de build').i + 1);
    expect(zoek.uses).toMatch(/^actions\/cache\/restore@v\d+$/);
    expect(zoek.tekst).toMatch(/^\s+id: merkje$/m);
    expect(zoek.tekst).toMatch(/^\s+lookup-only: true$/m);
    expect(zoek.tekst).toMatch(/^\s+key: \$\{\{ steps\.gemeten\.outputs\.sleutel \}\}$/m);
    // Geen restore-keys: een merkje van een andere build is geen merkje.
    expect(zoek.tekst).not.toContain('restore-keys');
    // Ook in een run die altijd meet: die bewaart een merkje dat er al is
    // niet nog eens.
    expect(zoek.if).toBe(HEEL);
  });

  it.each(JOBS)('%s: zonder merkje meet hij, met merkje niet', (job) => {
    expect(stap(job, 'Chromium').if).toBe(METEN);
    expect(stap(job, 'De schermen van').if).toBe(METEN);
    // Precies het omgekeerde: een deel meet, of zegt dat het dat niet deed.
    expect(stap(job, 'Overgeslagen').if).toBe(
      "steps.merkje.outputs.cache-hit == 'true' && env.ALTIJD_METEN != 'true'",
    );
    // Niets anders in de job hangt aan het merkje.
    const aan = stappen(job)
      .filter((s) => s.if.includes('steps.merkje'))
      .map((s) => s.name);
    expect(aan).toEqual([
      'Overgeslagen',
      'Chromium',
      'De schermen van ${{ matrix.site }} meten',
      'Het merkje van deze meting',
      'Het merkje bewaren',
    ]);
  });

  it.each(JOBS)('%s: het merkje komt alleen na een groene meting van de hele cursus', (job) => {
    const meten = stap(job, 'De schermen van');
    const maak = stap(job, 'Het merkje van deze meting');
    const bewaar = stap(job, 'Het merkje bewaren');
    expect(maak.i).toBe(meten.i + 1);
    expect(bewaar.i).toBe(maak.i + 1);
    // De laatste stappen van de job: na het bewaren kan niets meer rood worden.
    expect(bewaar.i).toBe(stappen(job).length - 1);
    for (const s of [maak, bewaar]) {
      expect(s.if).toBe(`${HEEL} && ${GEEN_TREFFER}`);
    }
    // Een stap na een rode stap draait alleen met always() of !cancelled(),
    // en een stap die rood mag zijn, houdt de volgende niet tegen.
    for (const s of [meten, maak, bewaar]) {
      expect(s.if).not.toMatch(/always\(\)|cancelled\(\)|failure\(\)/);
      expect(s.tekst).not.toContain('continue-on-error');
    }
    expect(meten.tekst).toContain(' --streng');
    expect(bewaar.uses).toMatch(/^actions\/cache\/save@v\d+$/);
    expect(bewaar.tekst).toMatch(/^\s+key: \$\{\{ steps\.gemeten\.outputs\.sleutel \}\}$/m);
    const pad = (tekst: string) => tekst.match(/^\s+path: (\S+)$/m)?.[1];
    expect(pad(bewaar.tekst)).toBe('.schermen-gemeten');
    expect(pad(stap(job, 'Al groen gemeten?').tekst)).toBe('.schermen-gemeten');
    expect(maak.tekst).toContain('.schermen-gemeten/');
  });

  it('de nachtelijke run en een handmatige volle run meten altijd', () => {
    const regel = workflow.match(/^ {2}ALTIJD_METEN: \$\{\{ (.+) \}\}$/m)?.[1];
    expect(regel).toBe(
      "github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && inputs.volledig)",
    );
    // Op het niveau van de workflow, dus voor beide jobs dezelfde.
    expect(workflow.match(/ALTIJD_METEN:/g)).toHaveLength(1);
    expect(workflow.indexOf('ALTIJD_METEN:')).toBeLessThan(workflow.indexOf('\njobs:\n'));
  });

  it('het script kent de cursus en het deel uit de sleutel van het merkje', () => {
    const { sleutel } = require('./build-hash.js');
    const s = sleutel({ os: 'ubuntu24', site: 'web', deel: 2, delen: 3, build: 'a', meter: 'b' });
    expect(s.startsWith('schermen-ubuntu24-web-2van3-')).toBe(true);
    // Geen andere cache in de workflow begint zo: een sleutel van een build
    // (`site-…`) kan nooit voor een merkje doorgaan.
    expect(workflow).not.toMatch(/key: schermen-/);
  });
});
