import { describe, expect, it } from 'vitest';
import { analyze, bibliotheekMappen } from './matchConcepts';
import { blanco, regelBegins, regelVan } from './plekken';
import type { CheckerConfig, Concept, ProjectFile, ProjectFiles } from './types';

function file(path: string, kind: string, content: string | null): ProjectFile {
  return { path, kind, content, sizeBytes: content?.length ?? 0, tooLarge: content === null };
}

function projectFiles(...files: ProjectFile[]): ProjectFiles {
  return Object.fromEntries(files.map((f) => [f.path, f]));
}

function config(concepts: Concept[]): CheckerConfig {
  return {
    subjects: [{ id: 'alles', label: 'Alles' }],
    concepts,
    fileKinds: [
      { id: 'html', label: 'HTML' },
      { id: 'css', label: 'CSS' },
      { id: 'js', label: 'JS' },
    ],
    classify: () => 'html',
    textKinds: ['html', 'css', 'js'],
    accept: '.html',
    teacher: { password: 'x', storageKey: 'x' },
    pdfFilename: () => 'x.pdf',
  };
}

function concept(id: string, detect: Concept['detect']): Concept {
  return { id, subject: 'alles', group: 'Groep', label: id, level: 'basis', detect };
}

const matchOf = (report: ReturnType<typeof analyze>, id: string) =>
  report.concepts.find((c) => c.id === id);

describe('analyze — regex-concepten', () => {
  it('telt voorkomens op over meerdere bestanden van hetzelfde soort', () => {
    const files = projectFiles(
      file('a.css', 'css', 'p { color: red; }'),
      file('b.css', 'css', 'h1 { color: blue; }\na { color: green; }'),
    );
    const report = analyze(
      files,
      config([concept('kleur', { type: 'regex', pattern: /color\s*:/g })]),
    );

    expect(matchOf(report, 'kleur')).toEqual({
      id: 'kleur',
      count: 3,
      used: true,
      plekken: [
        { bestand: 'a.css', regel: 1 },
        { bestand: 'b.css', regel: 1 },
        { bestand: 'b.css', regel: 2 },
      ],
    });
  });

  it('beperkt de detectie tot de soorten in detect.in', () => {
    const files = projectFiles(
      file('style.css', 'css', 'div { color: red; }'),
      file('script.js', 'js', 'const kleur = 1;'),
    );
    const cfg = config([
      concept('alleen-js', { type: 'regex', pattern: /color/g, in: ['js'] }),
      concept('alleen-css', { type: 'regex', pattern: /color/g, in: ['css'] }),
    ]);
    const report = analyze(files, cfg);

    expect(matchOf(report, 'alleen-js')?.used).toBe(false);
    expect(matchOf(report, 'alleen-css')?.used).toBe(true);
  });

  it('negeert bestanden zonder inhoud (te groot ingelezen)', () => {
    const files = projectFiles(file('groot.css', 'css', null));
    const report = analyze(files, config([concept('kleur', { type: 'regex', pattern: /color/g })]));

    expect(matchOf(report, 'kleur')?.used).toBe(false);
    expect(report.fileStats.skippedTooLarge).toBe(1);
  });

  it('negeert bestandssoorten die niet als tekst zijn aangemerkt', () => {
    const files = projectFiles(file('logo.png', 'image', 'data:image/png;base64,color'));
    const report = analyze(files, config([concept('kleur', { type: 'regex', pattern: /color/g })]));

    expect(matchOf(report, 'kleur')?.used).toBe(false);
  });
});

describe('analyze — pad-concepten', () => {
  it('herkent een pad ook als een eerder pad niet matcht', () => {
    const files = projectFiles(
      file('README.md', 'other', null),
      file('src/main.py', 'other', null),
    );
    const cfg = config([concept('main', { type: 'path', pattern: /(^|\/)main\.py$/g })]);
    const report = analyze(files, cfg);

    // Zonder ingelezen inhoud kan het bestand niet als code open: geen plek.
    expect(matchOf(report, 'main')).toEqual({ id: 'main', count: 1, used: true, plekken: [] });
  });

  it('scoort twee projecten achter elkaar hetzelfde met dezelfde config', () => {
    // Bewaakt de withoutGlobal()-guard in matchConcepts.ts. Een RegExp met /g
    // onthoudt zijn lastIndex tússen test()-aanroepen door, en de config (en
    // daarmee het RegExp-object) leeft net zo lang als de pagina. Zonder die
    // guard vindt de tweede analyse het pad dus niet meer — precies wat er
    // gebeurt als een docent twee projecten na elkaar nakijkt.
    const cfg = config([concept('main', { type: 'path', pattern: /(^|\/)main\.py$/g })]);
    const project = projectFiles(file('src/main.py', 'other', null));

    const eerste = analyze(project, cfg);
    const tweede = analyze(project, cfg);

    expect(matchOf(eerste, 'main')?.used).toBe(true);
    expect(matchOf(tweede, 'main')?.used).toBe(true);
  });

  it('geeft count 0 als geen enkel pad matcht', () => {
    const files = projectFiles(file('index.html', 'html', '<h1>Hoi</h1>'));
    const cfg = config([concept('main', { type: 'path', pattern: /(^|\/)main\.py$/g })]);

    expect(matchOf(analyze(files, cfg), 'main')).toEqual({
      id: 'main',
      count: 0,
      used: false,
      plekken: [],
    });
  });
});

describe('analyze — bestandsoverzicht en waarschuwingen', () => {
  it('telt bestanden per soort, ook een soort die niet in fileKinds staat', () => {
    const files = projectFiles(
      file('index.html', 'html', '<h1>Hoi</h1>'),
      file('style.css', 'css', 'p{}'),
      file('raar.xyz', 'onbekend', null),
    );
    const report = analyze(files, config([]));

    expect(report.fileStats.total).toBe(3);
    expect(report.fileStats.byKind.html).toBe(1);
    expect(report.fileStats.byKind.js).toBe(0);
    expect(report.fileStats.byKind.onbekend).toBe(1);
  });

  it('waarschuwt als er geen leesbare codebestanden zijn', () => {
    const report = analyze(projectFiles(file('foto.png', 'image', null)), config([]));

    expect(report.warnings).toHaveLength(1);
    expect(report.warnings[0]).toContain('Geen leesbare codebestanden');
  });

  it('waarschuwt niet zodra er één leesbaar codebestand is', () => {
    const report = analyze(projectFiles(file('index.html', 'html', '<h1>Hoi</h1>')), config([]));

    expect(report.warnings).toEqual([]);
  });
});

describe('analyze — minCount', () => {
  // Zonder minCount zouden "twee sensoren" en "vier sensoren" hetzelfde
  // concept zijn: allebei het patroon AnalogIR(, allebei used zodra er één
  // staat. De drempel is het enige dat ze uit elkaar houdt.
  const twee = concept('twee', { type: 'regex', pattern: /AnalogIR\(/g, minCount: 2 });
  const vier = concept('vier', { type: 'regex', pattern: /AnalogIR\(/g, minCount: 4 });

  const metSensoren = (n: number) =>
    analyze(
      projectFiles(
        file('main.py', 'html', Array.from({ length: n }, () => 'AnalogIR("A0")').join('\n')),
      ),
      config([twee, vier]),
    );

  it('telt door maar slaat pas aan vanaf de drempel', () => {
    const drie = metSensoren(3);
    expect(matchOf(drie, 'twee')).toMatchObject({ count: 3, used: true });
    expect(matchOf(drie, 'vier')).toMatchObject({ count: 3, used: false });
  });

  it('slaat aan zodra de drempel precies gehaald wordt', () => {
    expect(matchOf(metSensoren(4), 'vier')?.used).toBe(true);
  });

  it('zonder minCount volstaat één voorkomen', () => {
    const report = analyze(
      projectFiles(file('main.py', 'html', 'AnalogIR("A0")')),
      config([concept('een', { type: 'regex', pattern: /AnalogIR\(/g })]),
    );
    expect(matchOf(report, 'een')).toMatchObject({ count: 1, used: true });
  });
});

describe('analyze — handmatige concepten', () => {
  it('blijft ongebruikt, wat er ook in de bestanden staat', () => {
    // De docent vinkt dit aan; analyze() mag er nooit zelf iets van maken.
    const report = analyze(
      projectFiles(file('main.py', 'html', 'frame gebouwd batterijen robot')),
      config([concept('bouw', { type: 'handmatig' })]),
    );
    expect(matchOf(report, 'bouw')).toMatchObject({ count: 0, used: false });
  });

  it('telt wel gewoon mee in de conceptenlijst van het rapport', () => {
    const report = analyze(
      projectFiles(file('main.py', 'html', 'x')),
      config([concept('bouw', { type: 'handmatig' })]),
    );
    expect(report.concepts).toHaveLength(1);
  });
});

describe('analyze — buiten de lesstof', () => {
  it('is leeg als de config niet zoekt', () => {
    const report = analyze(projectFiles(file('a.html', 'html', '<canvas>')), config([]));
    expect(report.buitenLesstof).toEqual([]);
  });

  it('neemt de vondsten van de config over, los van de concepten', () => {
    const files = projectFiles(file('a.html', 'html', '<canvas></canvas>'));
    const report = analyze(files, {
      ...config([concept('p', { type: 'regex', pattern: /<p\b/g })]),
      buitenLesstof: (f) => [
        { groep: 'HTML-elementen', label: '<canvas>', count: 1, files: Object.keys(f) },
      ],
    });
    expect(report.buitenLesstof).toEqual([
      { groep: 'HTML-elementen', label: '<canvas>', count: 1, files: ['a.html'] },
    ]);
    expect(matchOf(report, 'p')?.used).toBe(false);
  });

  it('zoekt niet als de weergave er niets mee doet (leerling)', () => {
    let gezocht = false;
    const report = analyze(
      projectFiles(file('a.html', 'html', '<canvas></canvas>')),
      {
        ...config([]),
        buitenLesstof: () => {
          gezocht = true;
          return [{ groep: 'HTML-elementen', label: '<canvas>', count: 1, files: ['a.html'] }];
        },
      },
      { buitenLesstof: false },
    );
    expect(report.buitenLesstof).toEqual([]);
    expect(gezocht).toBe(false);
  });
});

describe('analyze — plekken', () => {
  it('noemt elke regel één keer, ook met twee treffers op dezelfde regel', () => {
    const files = projectFiles(
      file('a.css', 'css', 'p { color: red; } a { color: blue; }\n\nh1 { color: x; }'),
    );
    const report = analyze(
      files,
      config([concept('kleur', { type: 'regex', pattern: /color\s*:/g })]),
    );
    expect(matchOf(report, 'kleur')?.count).toBe(3);
    expect(matchOf(report, 'kleur')?.plekken).toEqual([
      { bestand: 'a.css', regel: 1 },
      { bestand: 'a.css', regel: 3 },
    ]);
  });

  it('onthoudt hooguit 50 plekken, maar telt door', () => {
    const tekst = Array.from({ length: 80 }, () => 'p { color: red; }').join('\n');
    const report = analyze(
      projectFiles(file('a.css', 'css', tekst)),
      config([concept('kleur', { type: 'regex', pattern: /color\s*:/g })]),
    );
    expect(matchOf(report, 'kleur')?.count).toBe(80);
    expect(matchOf(report, 'kleur')?.plekken).toHaveLength(50);
  });

  it('een pad-concept wijst alleen een tekstbestand aan, geen foto of geluid', () => {
    const files = projectFiles(
      file('static/foto.png', 'image', 'data:image/png;base64,AAAA'),
      file('static/stijl.css', 'css', 'p {}'),
    );
    const report = analyze(
      files,
      config([concept('static', { type: 'path', pattern: /^static\// })]),
    );
    expect(matchOf(report, 'static')).toMatchObject({
      used: true,
      plekken: [{ bestand: 'static/stijl.css', regel: 1 }],
    });
  });

  it('onthoudt geen plekken als de weergave ze niet toont, en telt hetzelfde', () => {
    const files = projectFiles(file('a.css', 'css', 'p { color: red; }\na { color: blue; }'));
    const cfg = config([concept('kleur', { type: 'regex', pattern: /color\s*:/g })]);
    const zonder = analyze(files, cfg, { plekken: false });
    expect(matchOf(zonder, 'kleur')).toEqual({ id: 'kleur', count: 2, used: true });
    expect(matchOf(analyze(files, cfg), 'kleur')?.count).toBe(2);
  });

  it('crasht niet op een patroon zonder g-vlag', () => {
    const report = analyze(
      projectFiles(file('a.css', 'css', 'p { color: red; }')),
      config([concept('kleur', { type: 'regex', pattern: /color\s*:/ })]),
    );
    expect(matchOf(report, 'kleur')?.used).toBe(true);
  });
});

describe('regelVan', () => {
  it('geeft het regelnummer van een positie, ook op de grens', () => {
    const begins = regelBegins('ab\ncd\n\nef');
    expect([0, 1, 2, 3, 5, 6, 7, 8].map((p) => regelVan(begins, p))).toEqual([
      1, 1, 1, 2, 2, 3, 4, 4,
    ]);
  });

  it('blanco houdt regeleinden en lengte gelijk', () => {
    expect(blanco('/*x\ny*/')).toBe('   \n   ');
  });
});

describe('analyze — onderdelen en extra concepten', () => {
  it('noemt welke onderdelen van een concept gevonden zijn', () => {
    const files = projectFiles(file('a.html', 'html', '<ul><li>x</li><li>y</li></ul>'));
    const report = analyze(
      files,
      config([
        concept('lijsten', {
          type: 'regex',
          pattern: /(?<d0><ol\b)|(?<d1><ul\b)|(?<d2><li\b)/g,
          delen: ['ol', 'ul', 'li'],
        }),
      ]),
    );
    expect(matchOf(report, 'lijsten')).toMatchObject({ used: true, count: 3, delen: ['li', 'ul'] });
  });

  it('telt met minDelen verschillende onderdelen, niet treffers', () => {
    // Drie keer dezelfde node is geen drie nieuwe nodes.
    const detect = {
      type: 'regex' as const,
      pattern: /type="(\w+)"/g,
      delen: true as const,
      minDelen: 3,
    };
    const drieKeerHetzelfde = analyze(
      projectFiles(file('a.html', 'html', 'type="Marker" type="Marker" type="Marker"')),
      config([concept('nodes', detect)]),
    );
    expect(matchOf(drieKeerHetzelfde, 'nodes')).toMatchObject({ used: false, count: 3 });
    const drieVerschillende = analyze(
      projectFiles(
        file('a.html', 'html', 'type="Marker" type="Timer"'),
        file('b.html', 'html', 'type="Path"'),
      ),
      config([concept('nodes', detect)]),
    );
    expect(matchOf(drieVerschillende, 'nodes')).toMatchObject({ used: true, count: 3 });
  });

  it('telt met soorten de soorten, en noemt ze zoals ze in het bestand staan', () => {
    // Een leerling had een CanvasModulate in twee levels: het rapport zei
    // "(2×)", en dat las als twee nieuwe nodes. Het aantal is nu het aantal
    // soorten; de plekken zijn nog steeds alle treffers.
    const detect = {
      type: 'regex' as const,
      pattern: /type="(\w+)"/g,
      delen: true as const,
      soorten: true,
    };
    const tweeKeer = analyze(
      projectFiles(
        file('level1.html', 'html', 'type="CanvasModulate"'),
        file('level2.html', 'html', 'type="CanvasModulate"'),
      ),
      config([concept('nodes', detect)]),
    );
    expect(matchOf(tweeKeer, 'nodes')).toMatchObject({
      used: true,
      count: 1,
      delen: ['CanvasModulate'],
    });
    expect(matchOf(tweeKeer, 'nodes')?.plekken).toHaveLength(2);
    const tweeSoorten = analyze(
      projectFiles(file('a.html', 'html', 'type="Marker2D" type="CanvasModulate" type="Marker2D"')),
      config([concept('nodes', detect)]),
    );
    expect(matchOf(tweeSoorten, 'nodes')).toMatchObject({
      count: 2,
      delen: ['CanvasModulate', 'Marker2D'],
    });
    // Zonder soorten verandert er niets: treffers, en kleine letters.
    const zonder = analyze(
      projectFiles(file('a.html', 'html', 'type="Marker2D" type="Marker2D"')),
      config([concept('nodes', { ...detect, soorten: undefined })]),
    );
    expect(matchOf(zonder, 'nodes')).toMatchObject({ count: 2, delen: ['marker2d'] });
  });

  it('neemt met delen: true de eerste groep als onderdeel', () => {
    const files = projectFiles(file('a.css', 'css', 'p { color: red; }\nh1, h2 { margin: 0; }'));
    const report = analyze(
      files,
      config([
        concept('tags', {
          type: 'regex',
          pattern: /(?:^|[,\n])\s*([a-z][a-z0-9]*)(?=\s*[{,])/g,
          delen: true,
        }),
      ]),
    );
    expect(matchOf(report, 'tags')?.delen).toEqual(['h1', 'h2', 'p']);
  });

  it('neemt met delen: true de groep die iets vond, ook in een later alternatief', () => {
    const files = projectFiles(
      file(
        'a.js',
        'js',
        "knop.addEventListener('mouseover', f);\nveld.addEventListener('click', g);",
      ),
      file('a.html', 'html', '<button onclick="f()">'),
    );
    const report = analyze(
      files,
      config([
        concept('events', {
          type: 'regex',
          pattern: /\bon([a-z]{3,})\s*=\s*["']|\baddEventListener\s*\(\s*['"]([a-z]+)/g,
          delen: true,
        }),
      ]),
    );
    expect(matchOf(report, 'events')?.delen).toEqual(['click', 'mouseover']);
  });

  it('telt met concepten: false alleen de bestanden, zonder afgeleide teksten', () => {
    let gemaakt = 0;
    const report = analyze(
      projectFiles(file('index.html', 'html', '<h1>x</h1>'), file('a.png', 'image', null)),
      {
        ...config([concept('kop', { type: 'regex', pattern: /<h1/g })]),
        afgeleid: [
          {
            kind: 'iets',
            van: ['html'],
            maak: (t) => {
              gemaakt++;
              return t;
            },
          },
        ],
      },
      { concepten: false, plekken: false, buitenLesstof: false },
    );
    expect(gemaakt).toBe(0);
    expect(report.concepts).toEqual([]);
    expect(report.fileStats.total).toBe(2);
    expect(report.warnings).toEqual([]);
  });

  it('zoekt in een afgeleide soort, met de regelnummers van het echte bestand', () => {
    // Alleen de tweede regel is code; de rest wordt spaties, met de
    // regeleinden erin.
    const html = '<p>if (dit) is tekst</p>\n<script>if (x) {}</script>';
    const alleenScript = (t: string) =>
      t.replace(/<script>([\s\S]*?)<\/script>|[^\n]/g, (_m, js) =>
        js === undefined ? ' ' : `        ${js}         `,
      );
    const report = analyze(projectFiles(file('index.html', 'html', html)), {
      ...config([concept('als', { type: 'regex', pattern: /\bif\s*\(/g, in: ['js-code'] })]),
      afgeleid: [{ kind: 'js-code', van: ['html'], maak: alleenScript }],
    });
    expect(matchOf(report, 'als')).toMatchObject({
      count: 1,
      used: true,
      plekken: [{ bestand: 'index.html', regel: 2 }],
    });
  });

  it('geeft een afgeleide soort de andere eigen bestanden mee, zonder bibliotheek', () => {
    // Robotica: een sensor die in sensoren.py staat, wordt in main.py
    // gelezen. Per bestand alleen was dat niet te zien.
    const gezien: string[][] = [];
    analyze(
      projectFiles(
        file('a.js', 'js', 'een // weg'),
        file('b.js', 'js', 'twee'),
        file('lib.min.js', 'js', 'drie'),
      ),
      {
        ...config([concept('x', { type: 'regex', pattern: /x/g, in: ['kopie'] })]),
        commentaar: { js: 'js' },
        bibliotheek: (pad) => pad.includes('.min.'),
        afgeleid: [
          {
            kind: 'kopie',
            van: ['js'],
            maak: (t, _soort, alle) => {
              gezien.push(alle);
              return t;
            },
          },
        ],
      },
    );
    expect(gezien).toEqual([
      ['een       ', 'twee'],
      ['een       ', 'twee'],
    ]);
  });

  it('slaat een afgeleide tekst met een andere lengte over, zodat geen plek verschuift', () => {
    const report = analyze(projectFiles(file('a.js', 'js', 'if (x) {}')), {
      ...config([concept('als', { type: 'regex', pattern: /\bif\s*\(/g, in: ['kort'] })]),
      afgeleid: [{ kind: 'kort', van: ['js'], maak: (t) => t.trim().slice(1) }],
    });
    expect(matchOf(report, 'als')?.used).toBe(false);
  });

  it('telt een bibliotheek niet mee, en noemt hem in een waarschuwing', () => {
    // Een project met alleen een kop en jQuery kreeg anders functies, lussen
    // en events op toegepast.
    const files = projectFiles(
      file('index.html', 'html', '<h1>Hoi</h1>'),
      file('js/jquery.min.js', 'js', 'function a(){for(;;){}}'),
      file('css/bootstrap.min.css', 'css', 'a:hover{}'),
    );
    const report = analyze(files, {
      ...config([
        concept('functie', { type: 'regex', pattern: /function/g }),
        concept('kop', { type: 'regex', pattern: /<h1/g }),
      ]),
      bibliotheek: (pad) => pad.includes('.min.'),
      buitenLesstof: (f) =>
        Object.keys(f).map((p) => ({ groep: 'x', label: p, count: 1, files: [p] })),
    });
    expect(matchOf(report, 'functie')?.used).toBe(false);
    expect(matchOf(report, 'kop')?.used).toBe(true);
    expect(report.buitenLesstof.map((v) => v.label)).toEqual(['index.html']);
    expect(report.warnings).toContain(
      'Niet meegeteld: css/bootstrap.min.css en js/jquery.min.js. Dat zijn bibliotheken, geen eigen code.',
    );
    // Het bestandsoverzicht telt ze wel: ze zitten in het project.
    expect(report.fileStats.total).toBe(3);
  });

  it('meldt niet dat er geen code is als er alleen een bibliotheek is', () => {
    const report = analyze(projectFiles(file('jquery.min.js', 'js', 'x')), {
      ...config([]),
      bibliotheek: () => true,
    });
    expect(report.warnings).toEqual([
      'Niet meegeteld: jquery.min.js. Dat is een bibliotheek, geen eigen code.',
    ]);
  });

  it('herkent extra concepten apart; die tellen niet mee bij de concepten', () => {
    const files = projectFiles(file('a.css', 'css', 'p { padding: 4px; }'));
    const report = analyze(files, {
      ...config([concept('kleur', { type: 'regex', pattern: /color\s*:/g })]),
      extra: [
        {
          id: 'padding',
          subject: 'alles',
          group: 'Box',
          label: 'padding',
          detect: { type: 'regex', pattern: /padding\s*:/g },
        },
      ],
    });
    expect(report.concepts.map((c) => c.id)).toEqual(['kleur']);
    expect(report.extra).toEqual([
      { id: 'padding', count: 1, used: true, plekken: [{ bestand: 'a.css', regel: 1 }] },
    ]);
  });
});

describe('analyze — commentaar en per bestand', () => {
  it('telt geen concept in commentaar als de config de taal kent', () => {
    const cfg = {
      ...config([
        concept('tof', { type: 'regex', pattern: /TimeOfFlight\(/g }),
        concept('toelichting', { type: 'regex', pattern: /#\s*\w/g, metCommentaar: true }),
      ]),
      textKinds: ['py'],
      commentaar: { py: 'python' as const },
    };
    const report = analyze(
      projectFiles(file('main.py', 'py', '# tof = TimeOfFlight()\nprint(1)\n')),
      cfg,
    );
    expect(matchOf(report, 'tof')?.used).toBe(false);
    // Een concept over commentaar zoekt in de tekst mét commentaar.
    expect(matchOf(report, 'toelichting')?.used).toBe(true);
  });

  it('eist minCount in één bestand met perBestand', () => {
    const cfg = config([
      concept('vier', { type: 'regex', pattern: /IR\(/g, minCount: 4, perBestand: true }),
      concept('vier-samen', { type: 'regex', pattern: /IR\(/g, minCount: 4 }),
    ]);
    const files = projectFiles(
      file('a.html', 'html', 'IR( IR('),
      file('b.html', 'html', 'IR( IR('),
    );
    const report = analyze(files, cfg);
    expect(matchOf(report, 'vier')?.used).toBe(false);
    expect(matchOf(report, 'vier-samen')?.used).toBe(true);
    const vier = analyze(projectFiles(file('a.html', 'html', 'IR( IR( IR( IR(')), cfg);
    expect(matchOf(vier, 'vier')?.used).toBe(true);
    expect(analyze(files, cfg, { plekken: false }).concepts[0].used).toBe(false);
  });

  it('eist minDelen in één bestand met perBestand', () => {
    const cfg = config([
      concept('pinnen', {
        type: 'regex',
        pattern: /IR\("(\w+)"\)/g,
        delen: true,
        minDelen: 3,
        perBestand: true,
      }),
    ]);
    const twee = (a: string, b: string) => `IR("${a}") IR("${b}")`;
    expect(
      matchOf(
        analyze(
          projectFiles(
            file('a.html', 'html', twee('A0', 'A1')),
            file('b.html', 'html', twee('A2', 'A3')),
          ),
          cfg,
        ),
        'pinnen',
      )?.used,
    ).toBe(false);
    expect(
      matchOf(
        analyze(projectFiles(file('a.html', 'html', `${twee('A0', 'A1')} IR("A2")`)), cfg),
        'pinnen',
      )?.used,
    ).toBe(true);
  });
});

describe('analyze — detectieVoor', () => {
  it('neemt per project een andere herkenning voor een concept', () => {
    const cfg = {
      ...config([concept('naam', { type: 'regex', pattern: /Global\./g })]),
      detectieVoor: (files: ProjectFiles) =>
        'spel.html' in files
          ? { naam: { type: 'regex' as const, pattern: /Spel\./g } }
          : ({} as Record<string, Concept['detect']>),
    };
    const report = analyze(projectFiles(file('spel.html', 'html', 'Spel.punten')), cfg);
    expect(matchOf(report, 'naam')?.used).toBe(true);
    expect(
      matchOf(analyze(projectFiles(file('a.html', 'html', 'Spel.x')), cfg), 'naam')?.used,
    ).toBe(false);
  });
});

describe('bibliotheekMappen', () => {
  it('noemt een bovenste map met veel bestanden één keer, en twee losse apart', () => {
    // Alleen de map lib/ van het bord: lib/ valt weg als gemeenschappelijke
    // map, en de melding noemde eerst alle 23 bestanden.
    const leaphy = ['actuators/buzzer.py', 'actuators/servo.py', 'sensors/tof.py', 'utils/i2c.py'];
    expect(bibliotheekMappen(leaphy.map((p) => `leaphymicropython/${p}`))).toEqual([
      'leaphymicropython (4 bestanden)',
    ]);
    expect(bibliotheekMappen(['static/js/htmx.min.js', 'static/css/pico.min.css'])).toEqual([
      'static/css/pico.min.css',
      'static/js/htmx.min.js',
    ]);
  });

  it('noemt een addon één keer, met het aantal bestanden', () => {
    const paden = Array.from({ length: 45 }, (_, i) => `addons/dialogue/onderdeel_${i}.gd`);
    expect(bibliotheekMappen([...paden, 'static/js/htmx.min.js'])).toEqual([
      'addons/dialogue (45 bestanden)',
      'static/js/htmx.min.js',
    ]);
    // Eén bestand in zo'n map: dan het bestand zelf.
    expect(bibliotheekMappen(['lib/leaphy/sensors/tof.py'])).toEqual(['lib/leaphy/sensors/tof.py']);
  });
});
