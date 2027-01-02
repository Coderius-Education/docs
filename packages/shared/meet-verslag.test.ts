import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MET_TABS, ZONDER_TABS, lessenIn, serveer } from '../../scripts/meet/build.mjs';
import { leesOpties } from '../../scripts/meet/opties.mjs';
import { foutenIn, splintersIn, verslag } from '../../scripts/meet/verslag.mjs';

// Het meetscript (scripts/meet-les-tabs.mjs) bepaalt in CI of een les op het
// scherm past, en had zelf geen test die het uitvoerde: zijn oordeel zat vast
// aan een browser. Het rekenwerk staat nu los in scripts/meet/.

const SCRIPT = join(__dirname, '../../scripts/meet-les-tabs.mjs');

const SCHERMEN = [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 390, height: 800, telefoon: true },
];
const rij = (extra: object = {}) => ({
  les: 'docs/les',
  tab: 'Uitleg',
  scherm: '1280x720',
  telefoon: false,
  over: -50,
  zijwaarts: 0,
  afgesneden: 0,
  afgebroken: 0,
  afgebrokenCode: 0,
  letters: 14.7,
  schuift: [],
  editors: [],
  klein: 0,
  kleinZonderVergroting: 0,
  velden: 0,
  stapregels: 1,
  volgendeLes: false,
  ...extra,
});
const meting = (extra: object = {}) => ({
  site: 'web',
  schermen: SCHERMEN,
  klik: false,
  open: false,
  rijen: [rij()],
  tabrijen: [{ les: 'docs/les', scherm: '1280x720', regels: 1 }],
  zonderTabs: [] as object[],
  splinters: [] as object[],
  dubbeleIds: [] as object[],
  opnieuwOpgebouwd: new Map<string, string>(),
  kolomBreedte: 100,
  teVroeg: [] as object[],
  uitzonderingen: [] as object[],
  ...extra,
});
const fouten = (extra: object = {}): string[] => foutenIn(meting(extra) as never);

describe('wat met --streng fout is', () => {
  it('niets, als elk scherm past', () => {
    expect(fouten()).toEqual([]);
  });

  it('een scherm dat te lang of te breed is, of code afsnijdt', () => {
    expect(fouten({ rijen: [rij({ over: 3 })] })).toEqual([
      'docs/les | Uitleg | 1280x720: 3 px te lang',
    ]);
    expect(fouten({ rijen: [rij({ zijwaarts: 8 })] })).toEqual([
      'docs/les | Uitleg | 1280x720: 8 px te breed',
    ]);
    expect(fouten({ rijen: [rij({ afgesneden: 12 })] })).toEqual([
      'docs/les | Uitleg | 1280x720: code 12 px afgesneden',
    ]);
  });

  it('met --klik ook een scherm dat na een klik niet meer past', () => {
    // De gids schrijft `--klik --streng` voor, en die eindigde op "Elk gemeten
    // scherm past" met de schermen die na een klik te lang waren in het verslag.
    expect(fouten({ rijen: [rij({ naUitvoeren: -4, naStappen: 0, naHulp: 9 })] })).toEqual([
      'docs/les | Uitleg | 1280x720: 9 px te lang na een klik op Tip en Oplossing in het veld',
    ]);
    // Was het al te lang, dan is dat de fout.
    expect(fouten({ rijen: [rij({ over: 5, naAntwoord: 60 })] })).toEqual([
      'docs/les | Uitleg | 1280x720: 5 px te lang',
    ]);
    // Een open uitklapblok schuift in zijn eigen vak.
    expect(fouten({ rijen: [rij({ naOpen: 30, naAllesOpen: 90 })] })).toEqual([]);
  });

  it('op een telefoon alleen zijwaarts schuiven', () => {
    const telefoon = { telefoon: true, scherm: '390x800' };
    const krap = { over: 900, afgesneden: 40, editors: [{ regels: 20, zichtbaar: 2 }] };
    expect(fouten({ rijen: [rij({ ...telefoon, ...krap })] })).toEqual([]);
    expect(fouten({ rijen: [rij({ ...telefoon, zijwaarts: 4 })] })).toHaveLength(1);
  });

  it('een editor die minder dan vijf regels laat zien, tenzij er niet meer zijn', () => {
    const editor = (regels: number, zichtbaar: number) =>
      fouten({ rijen: [rij({ editors: [{ regels, zichtbaar }] })] });
    expect(editor(20, 4)).toEqual([
      'docs/les | Uitleg | 1280x720: de editor laat 4 van de 20 regels zien',
    ]);
    expect(editor(20, 5)).toEqual([]);
    expect(editor(3, 3)).toEqual([]);
  });

  it('de rij tabbladen op twee regels, een dubbele id en een pagina die React opnieuw opbouwt', () => {
    expect(
      fouten({
        tabrijen: [{ les: 'docs/les', scherm: '1366x768', regels: 2 }],
        dubbeleIds: [{ les: 'docs/les', dubbel: ['uitleg'] }],
        opnieuwOpgebouwd: new Map([['docs/les', 'Error: Minified React error #418']]),
      }),
    ).toEqual([
      'docs/les | 1366x768: de rij tabbladen staat op 2 regels',
      "docs/les: dubbele id's uitleg",
      expect.stringMatching(/^docs\/les: React bouwt de pagina na het laden opnieuw op \(#418\)/),
    ]);
  });

  it('een pagina zonder tabbladen ook als code afbreekt; uitvoer mag dat', () => {
    const pagina = (extra: object) => fouten({ rijen: [], zonderTabs: [rij(extra)] });
    expect(pagina({ afgebroken: 2, afgebrokenCode: 0 })).toEqual([]);
    expect(pagina({ afgebroken: 2, afgebrokenCode: 1 })).toEqual([
      'docs/les | 1280x720: 1 codeblokken met een regel die afbreekt',
    ]);
    expect(pagina({ over: 5 })).toEqual(['docs/les | 1280x720: 5 px te lang']);
  });

  it('twee schermen die samen passen alleen in een cursus met volle schermen', () => {
    const splinters = [{ les: 'docs/les', eerste: 'A', tweede: 'B', over: 90 }];
    expect(fouten({ splinters })).toEqual([]);
    expect(fouten({ site: 'godot', splinters })).toEqual([
      expect.stringMatching(/A en B: passen samen op één scherm \(dan nog 90 px vrij\)/),
    ]);
  });
});

describe('een uitzondering', () => {
  const lang = { rijen: [rij({ over: 40 }), rij({ over: 30, tab: 'Opdracht' })] };

  it('geldt voor het tabblad dat hij noemt, of zonder tabblad voor de hele les', () => {
    const u = { site: 'web', les: 'docs/les', reden: 'een overzicht' };
    expect(fouten({ ...lang, uitzonderingen: [{ ...u, tab: 'Uitleg' }] })).toEqual([
      'docs/les | Opdracht | 1280x720: 30 px te lang',
    ]);
    expect(fouten({ ...lang, uitzonderingen: [u] })).toEqual([]);
  });

  it('van een andere cursus telt niet, en een pagina die React opnieuw opbouwt mag nooit', () => {
    const u = { site: 'python', les: 'docs/les', reden: 'x' };
    expect(fouten({ ...lang, uitzonderingen: [u] })).toHaveLength(2);
    expect(
      fouten({
        opnieuwOpgebouwd: new Map([['docs/les', '#418']]),
        uitzonderingen: [{ ...u, site: 'web' }],
      }),
    ).toHaveLength(1);
  });
});

describe('het verslag', () => {
  const tekst = (extra: object = {}): string => verslag(meting(extra) as never);

  it('telt per scherm wat past, met het langste scherm bovenaan', () => {
    const uit = tekst({
      rijen: [rij({ over: 10 }), rij({ over: 80, tab: 'Opdracht' }), rij({ tab: 'Past' })],
    });
    expect(uit).toContain('## 1280x720: 1 van 3 schermen passen');
    expect(uit.indexOf('| les | Opdracht | 0 | 80 |')).toBeGreaterThan(0);
    expect(uit.indexOf('| les | Opdracht |')).toBeLessThan(uit.indexOf('| les | Uitleg |'));
  });

  it('noemt na een klik alleen wat ervoor wel paste', () => {
    const rijen = [
      rij({ naUitvoeren: 30 }),
      rij({ over: 5, naUitvoeren: 60, tab: 'Al te lang' }),
      rij({ naUitvoeren: -10, tab: 'Goed' }),
    ];
    expect(tekst({ rijen })).not.toContain('Na een klik op');
    const uit = tekst({ rijen, klik: true });
    expect(uit).toContain('## Na een klik op Uitvoeren: 1 van 3 metingen niet meer passend');
    expect(uit).toContain('- les | Uitleg | 1280x720: 30 px te lang');
    expect(uit).not.toContain('Al te lang | 1280x720: 60');
  });

  it('noemt met --open het ergste blok', () => {
    const uit = tekst({
      open: true,
      rijen: [
        rij({
          naOpen: 20,
          naOpenBlok: 'Tip',
          naAllesOpen: 90,
          open: [{ blok: 'Tip' }, { blok: 'Antwoord' }],
        }),
      ],
    });
    expect(uit).toContain('"Tip" 20 px te lang');
    expect(uit).toContain('90 px te lang ("Tip", "Antwoord")');
  });

  it('noemt als laatste wat pas bij de tweede meting paste', () => {
    expect(tekst()).not.toContain('tweede meting');
    const uit = tekst({ teVroeg: [{ les: 'docs/les', id: 'uitleg', scherm: '1280x720' }] });
    expect(uit).toMatch(
      /\n## Pas bij de tweede meting passend: 1 schermen\n\n- docs\/les \| uitleg \| 1280x720$/,
    );
  });

  it('is het enige dat naar de uitvoer gaat: met --json staat daar alleen JSON', () => {
    // De lijst van de tweede meting kwam er los achteraan, ook achter de JSON.
    expect(readFileSync(SCRIPT, 'utf8').match(/console\.log\(|stdout/g)).toHaveLength(1);
  });

  it('zegt niets over de breedte van de les als er geen tabbladen gemeten zijn', () => {
    expect(tekst()).toContain('De les gebruikt 100% van de breedte');
    expect(tekst({ rijen: [], tabrijen: [], kolomBreedte: null })).not.toContain('null');
  });
});

describe('versplinterde schermen', () => {
  it('kijkt op het kleinste brede scherm, en niet over een les heen', () => {
    const stap = (les: string, tab: string, scherm = '1280x720') =>
      rij({ les, tab, scherm, over: -400, inhoud: 100, werkvorm: 'stap', naast: false });
    expect(splintersIn([stap('a', 'Een'), stap('b', 'Twee')], SCHERMEN)).toEqual([]);
    const samen = [stap('a', 'Een'), stap('a', 'Twee')];
    expect(splintersIn(samen, SCHERMEN)).toMatchObject([
      { les: 'a', eerste: 'Een', tweede: 'Twee' },
    ]);
    expect(splintersIn([stap('a', 'Een', '1366x768'), samen[1]], SCHERMEN)).toEqual([]);
  });
});

describe('de vlaggen', () => {
  it('zonder vlaggen: web, vier lessen tegelijk, zonder Python', () => {
    expect(leesOpties([])).toMatchObject({
      site: 'web',
      tegelijk: 4,
      deel: 1,
      delen: 1,
      alleen: [],
      zonderPython: true,
      streng: false,
      bronnen: undefined,
    });
  });

  it('leest de site, meer lessen, een deel en de bronnen', () => {
    const vlaggen = [
      '--les=a',
      'python',
      '--les=b/c',
      '--deel=2/6',
      '--bronnen=x.json',
      '--streng',
    ];
    expect(leesOpties(vlaggen)).toMatchObject({
      site: 'python',
      alleen: ['a', 'b/c'],
      deel: 2,
      delen: 6,
      bronnen: 'x.json',
      streng: true,
    });
  });

  it('Python laadt met --klik, --met-python en --vaste-wacht', () => {
    for (const vlag of ['--klik', '--met-python', '--vaste-wacht'])
      expect(leesOpties([vlag]).zonderPython, vlag).toBe(false);
  });

  it('elke andere vlag zet zijn eigen keuze aan, en verder niets', () => {
    const standaard = leesOpties([]);
    for (const [vlag, keuze] of [
      ['--json', 'alsJson'],
      ['--open', 'open'],
      ['--profiel', 'profiel'],
      ['--verborgen-balken', 'verborgenBalken'],
      ['--lijst-dicht', 'lijstDicht'],
      ['--streng', 'streng'],
    ])
      expect(leesOpties([vlag]), vlag).toEqual({ ...standaard, [keuze]: true });
  });

  it('een deel dat niet bestaat is een fout, geen lege meting', () => {
    for (const deel of ['5/2', '0/2', 'x'])
      expect(() => leesOpties([`--deel=${deel}`]), deel).toThrow(/schrijf --deel=/);
  });
});

describe('de build', () => {
  let build = '';
  const zet = (pad: string, inhoud: string) => {
    mkdirSync(join(build, pad, '..'), { recursive: true });
    writeFileSync(join(build, pad), inhoud);
  };
  const maak = () => {
    build = mkdtempSync(join(tmpdir(), 'meet-'));
    zet('docs/b/index.html', `<div ${MET_TABS}></div>`);
    zet('docs/a.html', `<div ${ZONDER_TABS}></div>`);
    zet('lego_auto/intro/index.html', `<div ${MET_TABS}></div>`);
    zet('docs/leeg/index.html', '<p>een cheatsheet</p>');
    zet('assets/x/index.html', `<div ${MET_TABS}></div>`);
  };
  afterEach(() => rmSync(build, { recursive: true, force: true }));

  it('een --les die geen les raakt is een fout, ook naast een die dat wel doet', () => {
    // "Elk gemeten scherm past", terwijl de les waar het om ging niet gemeten
    // was. Het script stopt hier voordat Chromium start.
    build = mkdtempSync(join(tmpdir(), 'meet-'));
    zet('sites/informatica/web/build/docs/a/index.html', `<div ${MET_TABS}></div>`);
    const draai = (...vlaggen: string[]) => {
      const uit = spawnSync(process.execPath, [SCRIPT, 'web', ...vlaggen], {
        cwd: build,
        encoding: 'utf8',
        timeout: 30_000,
      });
      return [uit.status, uit.stderr.split('. ')[0]];
    };
    expect(draai('--les=docs/a', '--les=b')).toEqual([2, 'Geen les met b in het pad']);
    // Een komma maakt er geen twee lessen van: de vlag mag vaker.
    expect(draai('--les=docs/a,b')).toEqual([2, 'Geen les met docs/a,b in het pad']);
  });

  it('vindt de lessen in elke docs-map, met het merk waar je om vraagt', () => {
    maak();
    expect(lessenIn(build, [MET_TABS]).sort()).toEqual(['docs/b', 'lego_auto/intro']);
    expect(lessenIn(build, [MET_TABS, ZONDER_TABS]).sort()).toEqual([
      'docs/a',
      'docs/b',
      'lego_auto/intro',
    ]);
  });

  it('serveert hem onder zijn eigen pad, met en zonder .html', async () => {
    maak();
    const server = await serveer(build, '/web/');
    const { port } = server.address() as { port: number };
    const haal = async (pad: string) => {
      const antwoord = await fetch(`http://127.0.0.1:${port}${pad}`);
      return [antwoord.status, antwoord.headers.get('content-type')];
    };
    const html = [200, 'text/html; charset=utf-8'];
    expect(await haal('/web/docs/b')).toEqual(html);
    expect(await haal('/web/docs/a')).toEqual(html);
    expect((await haal('/web/docs/c'))[0]).toBe(404);
    expect((await haal('/docs/b'))[0]).toBe(404);
    await new Promise((r) => server.close(r));
  });
});
