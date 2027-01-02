import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  METER,
  MET_COMMIT,
  WORKFLOW,
  aanroepen,
  bestandenIn,
  buildHash,
  meterHash,
  overzicht,
  sleutel,
  zonderCommit,
} = require('./build-hash.js');

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// De meting van elk scherm overslaan als deze build al groen gemeten is: een
// vingerafdruk van de gebouwde site en van de meter. Een vingerafdruk die
// gelijk blijft waar de site veranderde, laat een scherm dat niet past stil
// door; een die verandert waar niets veranderde, slaat nooit iets over.

function build(bestanden: Record<string, string>): string {
  const map = mkdtempSync(join(tmpdir(), 'build-hash-'));
  for (const [rel, inhoud] of Object.entries(bestanden)) {
    mkdirSync(dirname(join(map, rel)), { recursive: true });
    writeFileSync(join(map, rel), inhoud);
  }
  return map;
}

const SITE = {
  'index.html': '<h1>Thuis</h1>',
  'docs/les/index.html': '<h1>Les</h1><script src="/assets/js/main.abc.js"></script>',
  'assets/js/main.abc.js': 'console.log(1)',
  'assets/css/styles.def.css': 'h1 { color: red }',
  'effective-settings.json': JSON.stringify({ version: 1, commit: 'aaa', dirty: false, site: 'x' }),
  'sidebar-manifest.json': JSON.stringify({
    version: 1,
    sidebars: {},
    commit: 'aaa',
    dirty: false,
  }),
};

describe('buildHash: de vingerafdruk van een gebouwde site', () => {
  it('dezelfde bestanden, dezelfde vingerafdruk, in welke volgorde ze ook geschreven zijn', () => {
    const omgekeerd = Object.fromEntries(Object.entries(SITE).reverse());
    expect(buildHash(build(SITE))).toBe(buildHash(build(omgekeerd)));
    expect(buildHash(build(SITE))).toMatch(/^[0-9a-f]{64}$/);
  });

  it('de commit van de build telt niet mee: elke commit bouwt anders gelijk', () => {
    const later = {
      ...SITE,
      'effective-settings.json': JSON.stringify({
        version: 1,
        commit: 'bbb',
        dirty: false,
        site: 'x',
      }),
      'sidebar-manifest.json': JSON.stringify({
        version: 1,
        sidebars: {},
        commit: null,
        dirty: true,
      }),
    };
    expect(buildHash(build(later))).toBe(buildHash(build(SITE)));
  });

  it('de rest van zo’n manifest telt wel mee', () => {
    const anders = {
      ...SITE,
      'sidebar-manifest.json': JSON.stringify({
        version: 1,
        sidebars: { nieuw: [] },
        commit: 'aaa',
        dirty: false,
      }),
    };
    expect(buildHash(build(anders))).not.toBe(buildHash(build(SITE)));
  });

  it('alleen de manifesten in de root: een les die zo heet, telt helemaal mee', () => {
    const les = { ...SITE, 'docs/effective-settings.json': '{"commit":"aaa"}' };
    const later = { ...SITE, 'docs/effective-settings.json': '{"commit":"bbb"}' };
    expect(buildHash(build(les))).not.toBe(buildHash(build(later)));
  });

  it('wat comprimeer.mjs erbij zet, telt niet mee: schermen-direct comprimeert niet', () => {
    const gecomprimeerd = {
      ...SITE,
      'index.html.gz': 'gz',
      'index.html.br': 'br',
      'assets/js/main.abc.js.br': 'br',
    };
    expect(buildHash(build(gecomprimeerd))).toBe(buildHash(build(SITE)));
  });

  it.each([
    ['een pagina', { 'docs/les/index.html': '<h1>Les</h1><p>Een regel erbij.</p>' }],
    ['de opmaak', { 'assets/css/styles.def.css': 'h1 { color: red; font-size: 3rem }' }],
    ['een script', { 'assets/js/main.abc.js': 'console.log(2)' }],
    ['een nieuw bestand', { 'docs/nieuw/index.html': '<h1>Nieuw</h1>' }],
  ])('verandert met %s', (_wat, wijziging) => {
    expect(buildHash(build({ ...SITE, ...wijziging }))).not.toBe(buildHash(build(SITE)));
  });

  it('verandert als een bestand anders heet, ook met dezelfde inhoud', () => {
    const { 'assets/js/main.abc.js': script, ...rest } = SITE;
    const hernoemd = { ...rest, 'assets/js/main.xyz.js': script };
    expect(buildHash(build(hernoemd))).not.toBe(buildHash(build(SITE)));
  });

  it('twee bestanden die hun inhoud ruilen, zijn een andere site', () => {
    const geruild = {
      ...SITE,
      'index.html': SITE['docs/les/index.html'],
      'docs/les/index.html': SITE['index.html'],
    };
    expect(buildHash(build(geruild))).not.toBe(buildHash(build(SITE)));
  });

  it('bestandenIn sorteert op het pad, niet op de taal van de machine', () => {
    expect(
      bestandenIn(build({ 'b.html': '', 'a/z.html': '', 'B.html': '', 'a.html': '' })),
    ).toEqual(['B.html', 'a.html', 'a/z.html', 'b.html']);
  });

  it('een manifest dat geen JSON meer is, telt zoals het is', () => {
    expect(zonderCommit('effective-settings.json', Buffer.from('kapot')).toString()).toBe('kapot');
    expect(zonderCommit('index.html', Buffer.from('{"commit":"a"}')).toString()).toBe(
      '{"commit":"a"}',
    );
  });
});

describe('MET_COMMIT: elk bestand waar de commit van de build in staat', () => {
  // Een derde manifest met de commit erin maakt elke build weer anders dan de
  // vorige: dan slaat CI nooit meer iets over, zonder dat iets rood wordt.
  it('elke plugin die buildCommit gebruikt, schrijft een bestand uit de lijst', () => {
    const map = join(ROOT, 'packages/shared/plugins');
    const gebruikers = readdirSync(map)
      .filter((naam) => naam.endsWith('.js') && naam !== 'build-commit.js')
      .filter((naam) => /buildCommit\(/.test(readFileSync(join(map, naam), 'utf8')));
    expect(gebruikers.length).toBeGreaterThan(0);
    const geschreven = gebruikers.map((naam) => {
      const bron = readFileSync(join(map, naam), 'utf8');
      return MET_COMMIT.find((bestand: string) => bron.includes(bestand)) ?? `${naam}: ?`;
    });
    expect(geschreven.sort()).toEqual([...MET_COMMIT].sort());
  });

  it('buildCommit wordt alleen in de plugins gebruikt', () => {
    const elders = execFileSync(
      'git',
      ['grep', '-l', 'buildCommit(', '--', 'packages', 'sites', 'scripts'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .split('\n')
      .filter(Boolean)
      .filter((pad) => !pad.startsWith('packages/shared/plugins/') && !pad.endsWith('.test.ts'));
    expect(elders).toEqual([]);
  });
});

describe('MET_COMMIT en een service worker', () => {
  // Een PWA zet van elk bestand in zijn precache een revisie in sw.js. Met de
  // manifesten erbij was sw.js bij elke commit anders, en dat bestand laadt
  // de browser wel: de build van play was nooit gelijk aan een vorige.
  it('een site met een PWA houdt die manifesten buiten de precache', () => {
    const configs = execFileSync('git', ['ls-files', 'sites/**/docusaurus.config.ts'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .filter((pad) => readFileSync(join(ROOT, pad), 'utf8').includes('plugin-pwa'));
    expect(configs).toContain('sites/informatica/play/docusaurus.config.ts');
    for (const pad of configs) {
      const bron = readFileSync(join(ROOT, pad), 'utf8');
      const overslaan = bron.match(/globIgnores:\s*\[([^\]]*)\]/)?.[1] ?? '';
      for (const bestand of MET_COMMIT as string[]) {
        expect(overslaan, `${pad}: ${bestand}`).toContain(`'${bestand}'`);
      }
    }
  });
});

describe('overzicht: waar twee builds verschillen', () => {
  it('een groep per bestand in de root en per map op het tweede niveau', () => {
    const groepen = overzicht(build(SITE)).map(([groep]: [string, string]) => groep);
    expect(groepen).toEqual([
      'assets/css',
      'assets/js',
      'docs/les',
      'effective-settings.json',
      'index.html',
      'sidebar-manifest.json',
    ]);
  });

  it('alleen de groep met de wijziging verandert, en de commit telt ook hier niet', () => {
    const per = (bestanden: Record<string, string>) =>
      Object.fromEntries(overzicht(build(bestanden)) as [string, string][]);
    const voor = per(SITE);
    const na = per({
      ...SITE,
      'docs/les/index.html': '<h1>Les</h1><p>Anders.</p>',
      'effective-settings.json': JSON.stringify({
        version: 1,
        commit: 'bbb',
        dirty: false,
        site: 'x',
      }),
      'index.html.br': 'br',
    });
    const anders = Object.keys(voor).filter((groep) => voor[groep] !== na[groep]);
    expect(anders).toEqual(['docs/les']);
    expect(Object.keys(na)).toEqual(Object.keys(voor));
  });
});

describe('meterHash: de vingerafdruk van de meter', () => {
  /** Een kopie van de meter in een lege map, om er één ding in te veranderen. */
  function kopie(): string {
    const root = mkdtempSync(join(tmpdir(), 'meter-'));
    for (const rel of [...METER, WORKFLOW, 'package.json']) {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      cpSync(join(ROOT, rel), join(root, rel));
    }
    return root;
  }

  it('in een kopie gelijk aan de repo', () => {
    expect(meterHash(kopie())).toBe(meterHash(ROOT));
  });

  it.each(METER as string[])('verandert met %s', (rel) => {
    const root = kopie();
    writeFileSync(join(root, rel), `${readFileSync(join(root, rel), 'utf8')}\n`);
    expect(meterHash(root)).not.toBe(meterHash(ROOT));
  });

  it('verandert met de versie van Playwright: een andere Chromium meet anders', () => {
    const root = kopie();
    const pakket = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(pakket.devDependencies.playwright).toMatch(/^\d+\.\d+\.\d+$/);
    pakket.devDependencies.playwright = '0.0.1';
    writeFileSync(join(root, 'package.json'), JSON.stringify(pakket));
    expect(meterHash(root)).not.toBe(meterHash(ROOT));
  });

  it('verandert met de vlaggen waarmee de workflow het script aanroept', () => {
    const root = kopie();
    const workflow = readFileSync(join(root, WORKFLOW), 'utf8');
    expect(workflow).toContain('--streng');
    writeFileSync(join(root, WORKFLOW), workflow.replaceAll(' --streng', ''));
    expect(meterHash(root)).not.toBe(meterHash(ROOT));
  });

  it('verandert niet met de rest van de workflow', () => {
    const root = kopie();
    writeFileSync(
      join(root, WORKFLOW),
      `${readFileSync(join(root, WORKFLOW), 'utf8')}\n# een regel erbij\n`,
    );
    expect(meterHash(root)).toBe(meterHash(ROOT));
  });

  it('de workflow roept het meetscript aan, en dat telt mee', () => {
    const regels = aanroepen(readFileSync(join(ROOT, WORKFLOW), 'utf8'));
    expect(regels.length).toBeGreaterThan(0);
    for (const regel of regels) expect(regel).toMatch(/^run: node scripts\/meet-les-tabs\.mjs /);
  });

  it('alles wat het meetscript uit de repo laadt, staat in METER', () => {
    const start = 'scripts/meet-les-tabs.mjs';
    const bron = readFileSync(join(ROOT, start), 'utf8');
    // Ook wat een onderdeel in scripts/meet/ weer laadt.
    const geladen = new Set<string>();
    const rij = [start];
    for (let pad = rij.pop(); pad; pad = rij.pop()) {
      if (!pad.startsWith('scripts/')) continue;
      for (const [, doel] of readFileSync(join(ROOT, pad), 'utf8').matchAll(
        /(?:require\(|from\s+|\()\s*['"](\.\.?\/[^'"]+\.(?:js|mjs))['"]/g,
      )) {
        const rel = join(pad, '..', doel).split('\\').join('/');
        if (!geladen.has(rel)) rij.push(rel);
        geladen.add(rel);
      }
    }
    expect([...geladen]).toContain('packages/shared/meet-selectie.js');
    expect([...geladen].filter((p) => p.startsWith('scripts/meet/'))).toHaveLength(6);
    for (const rel of geladen) expect(METER, rel).toContain(rel);
    // En de uitzonderingen, die het script bij naam leest.
    expect(bron).toContain('meet-les-tabs-uitzonderingen.json');
    expect(METER).toContain('scripts/meet-les-tabs-uitzonderingen.json');
  });
});

describe('sleutel: het merkje van één deel', () => {
  const basis = { os: 'ubuntu24', site: 'linux', deel: 1, delen: 1, build: 'a', meter: 'b' };

  it('noemt het image, de cursus en het deel', () => {
    expect(sleutel(basis)).toMatch(/^schermen-ubuntu24-linux-1van1-[0-9a-f]{32}$/);
    expect(sleutel({ ...basis, deel: 2, delen: 6 })).toMatch(/^schermen-ubuntu24-linux-2van6-/);
  });

  it.each([
    ['een andere build', { build: 'c' }],
    ['een andere meter', { meter: 'c' }],
    ['een ander deel', { deel: 2, delen: 2 }],
    ['een andere verdeling', { delen: 2 }],
    ['een andere cursus', { site: 'web' }],
    ['een ander image', { os: 'ubuntu26' }],
  ])('%s is een ander merkje', (_wat, anders) => {
    expect(sleutel({ ...basis, ...anders })).not.toBe(sleutel(basis));
  });

  it('build en meter lopen niet in elkaar over', () => {
    expect(sleutel({ ...basis, build: 'ab', meter: 'c' })).not.toBe(
      sleutel({ ...basis, build: 'a', meter: 'bc' }),
    );
  });
});

describe('scripts/build-hash.mjs', () => {
  const draai = (...args: string[]) =>
    execFileSync('node', ['scripts/build-hash.mjs', ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  it('zonder build stopt het met een melding, niet met een lege sleutel', () => {
    expect(() => draai('bestaat-niet')).toThrow();
  });
});
