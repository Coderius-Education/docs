import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLOOM,
  NIVEAUS,
  cijferKolommen,
  cijferTekst,
  cijferVoor,
  heeftExpert,
  kolommenVoorOnderwerp,
  leesLeerdoelen,
  moeilijkhedenTekst,
  moeilijkheidVoorstel,
  onderwerpenOpNiveau,
  opsomming,
  overgang,
  projectNiveaus,
  projectenOpNiveau,
  sjabloonZin,
  verschilTelling,
  verschillen,
} from './leerdoelen';
import { SITES, siteDir } from './sites';

const require = createRequire(import.meta.url);
const ROOT = join(__dirname, '..', '..');
const plugin = require('./plugins/leerdoelen.js');

// De leerdoelen per cursus (src/leerdoelen.json) en de beoordeling volgens
// Bloom (leerdoelen/bloom.json): de vorm van elk bestand, het cijfer uit het
// beoordelingsblad, het voorstel voor de moeilijkheid, en de routes.

function bestaat(pad: string): boolean {
  try {
    readFileSync(pad);
    return true;
  } catch {
    return false;
  }
}

const MET_LEERDOELEN = SITES.filter((s) =>
  bestaat(join(ROOT, siteDir(s.id), 'src', 'leerdoelen.json')),
);

describe('src/leerdoelen.json per cursus', () => {
  it('heeft minstens één cursus met leerdoelen', () => {
    expect(MET_LEERDOELEN.map((s) => s.id)).toContain('web');
  });

  for (const site of MET_LEERDOELEN) {
    it(`${site.id}: elke rij staat op één regel, zodat je de niveaus naast elkaar ziet`, () => {
      // Biome verdeelde een te lange rij over tien regels (Godot); de override
      // in biome.json geeft leerdoelen.json daarom een ruime regelbreedte.
      const bestand = join(ROOT, siteDir(site.id), 'src', 'leerdoelen.json');
      const tekst = readFileSync(bestand, 'utf8');
      const aantal = JSON.parse(tekst).concepten.length;
      // Alleen de regels van de concepten: de onderwerpen mogen er ook zo staan.
      const concepten = tekst.slice(tekst.indexOf('"concepten": ['));
      const rijen = concepten.split('\n').filter((r) => /^ {4}\{ "id": .* \},?$/.test(r));
      expect(rijen.length, 'rijen op één regel').toBe(aantal);
    });

    it(`${site.id}: klopt met de vorm`, () => {
      const bestand = join(ROOT, siteDir(site.id), 'src', 'leerdoelen.json');
      expect(() =>
        leesLeerdoelen(JSON.parse(readFileSync(bestand, 'utf8')), bestand),
      ).not.toThrow();
    });
  }
});

describe('alleen niveaus, geen schoolsoorten', () => {
  it('noemt geen schoolsoort in de leerdoelen, de niveaus of de pagina', () => {
    const bestanden = [
      join(__dirname, 'leerdoelen', 'niveaus.json'),
      join(__dirname, 'leerdoelen', 'bloom.json'),
      ...[
        'Bloom',
        'LeerdoelenPagina',
        'NiveauPagina',
        'Niveau',
        'Vergelijking',
        'VergelijkPagina',
        'Tentamen',
      ].map((c) => join(__dirname, 'components', 'Leerdoelen', `${c}.tsx`)),
      ...MET_LEERDOELEN.map((s) => join(ROOT, siteDir(s.id), 'src', 'leerdoelen.json')),
    ];
    for (const bestand of bestanden) {
      expect(readFileSync(bestand, 'utf8'), bestand).not.toMatch(/\b(havo|vwo)\b/i);
    }
  });
});

describe('ankers op de leerdoelenpagina', () => {
  it('maakt elke kop met een id met Heading, zodat Docusaurus het anker kent', () => {
    // Een kale <h2 id="bloom"> staat wel in de HTML, maar Docusaurus kent het
    // anker niet: een link naar leerdoelen#bloom gaf bij fullstack een
    // waarschuwing en liet de build van robotica (onBrokenAnchors: 'throw')
    // stoppen. @theme/Heading meldt het anker aan.
    const map = join(__dirname, 'components', 'Leerdoelen');
    const kaal = readdirSync(map)
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) =>
        [...readFileSync(join(map, f), 'utf8').matchAll(/<h[1-6]\b[^>]*\bid=/g)].map(
          (m) => `${f}: ${m[0]}`,
        ),
      );
    expect(kaal).toEqual([]);
  });
});

describe('de moeilijkheden in de tekst', () => {
  it('noemt alleen de moeilijkheden die de cursus gebruikt', () => {
    // De vergelijking zei "basis, gevorderd of expert", ook bij robotica,
    // dat geen expert heeft. moeilijkhedenTekst kijkt in de leerdoelen.
    const map = join(__dirname, 'components', 'Leerdoelen');
    const zonderCommentaar = (bron: string) =>
      bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const vast = readdirSync(map)
      .filter((f) => f.endsWith('.tsx'))
      .filter((f) =>
        /basis,? (of )?gevorderd/i.test(zonderCommentaar(readFileSync(join(map, f), 'utf8'))),
      );
    expect(vast).toEqual([]);
  });
});

describe('een concept op de pagina', () => {
  it('toont overal waar het concept staat ook zijn toelichting', () => {
    // De vergelijking liet de toelichting weg. Bij fullstack hangen twee
    // rijen aan één les, en die les heet zoals een van de twee; zonder
    // toelichting stond daar twee keer bijna hetzelfde, bij gevorderd en bij
    // expert.
    const map = join(__dirname, 'components', 'Leerdoelen');
    const zonder = readdirSync(map)
      .filter((f) => f.endsWith('.tsx'))
      .filter((f) => {
        const bron = readFileSync(join(map, f), 'utf8');
        return /\{c\.concept\}/.test(bron) && !/c\.toelichting/.test(bron);
      });
    expect(zonder).toEqual([]);
  });
});

describe('leesLeerdoelen', () => {
  const goed = {
    niveaus: ['1', '3'],
    onderwerpen: [{ id: 'gd', label: 'GDScript' }],
    concepten: [
      { id: 'gd-groups', onderwerp: 'gd', concept: 'groups', 1: 'gevorderd', 3: 'basis' },
      {
        id: 'gd-loops',
        onderwerp: 'gd',
        concept: 'loops',
        bloom: 'toepassen',
        1: 'gevorderd',
        3: 'expert',
      },
    ],
  };

  it('leest gevorderdInGroepen en weigert een aantal dat niet kan', () => {
    const metGroepen = {
      ...goed,
      onderwerpen: [...goed.onderwerpen, { id: 'py', label: 'Python' }],
      concepten: [
        { ...goed.concepten[0], groep: 'A' },
        { ...goed.concepten[1], groep: 'B' },
        { id: 'py-lijst', onderwerp: 'py', concept: 'een lijst', 1: 'basis', 3: 'basis' },
      ],
    };
    const lees = (gevorderdInGroepen: unknown) =>
      leesLeerdoelen({ ...metGroepen, gevorderdInGroepen });
    expect(lees({ 1: { gd: 2 } }).gevorderdInGroepen).toEqual({ 1: { gd: 2 } });
    // Op niveau 3 is er maar één groep met een gevorderd concept (B, expert).
    expect(() => lees({ 3: { gd: 2 } })).toThrow('maar 1 met een gevorderd concept');
    expect(() => lees({ 1: { gd: 1 } })).toThrow('2 of meer');
    expect(() => lees({ 2: { gd: 2 } })).toThrow("onbekend niveau '2'");
    expect(() => lees({ 1: { xx: 2 } })).toThrow("onbekend onderwerp 'xx'");
    // Zonder onderwerp ertussen ging dit eerst stil door, en deed de regel niets.
    expect(() => lees({ 1: 2 })).toThrow('een object per onderwerp');
    // Een rij zonder groep heeft in de nakijker de moeilijkheid als groep.
    expect(() =>
      leesLeerdoelen({
        ...metGroepen,
        concepten: [goed.concepten[0], ...metGroepen.concepten.slice(1)],
        gevorderdInGroepen: { 1: { gd: 2 } },
      }),
    ).toThrow('niet elke rij een groep');
    // Met één onderwerp gaat het voorstel al per groep: de regel doet dan niets.
    expect(() =>
      leesLeerdoelen({
        ...metGroepen,
        concepten: metGroepen.concepten.map((c) => (c.onderwerp === 'py' ? { ...c, 1: null } : c)),
        gevorderdInGroepen: { 1: { gd: 2 } },
      }),
    ).toThrow('alleen gd');
  });

  it('kent vier niveaus, voor elke cursus dezelfde', () => {
    expect(NIVEAUS.map((n) => n.label)).toEqual(['Niveau 1', 'Niveau 2', 'Niveau 3', 'Niveau 4']);
  });

  it('zet de niveaus van een rij bij elkaar, met de naam van het niveau', () => {
    const uit = leesLeerdoelen(goed);
    expect(uit.niveaus).toEqual([
      { id: '1', label: 'Niveau 1' },
      { id: '3', label: 'Niveau 3' },
    ]);
    expect(uit.concepten).toEqual([
      {
        id: 'gd-groups',
        onderwerp: 'gd',
        concept: 'groups',
        niveau: { 1: 'gevorderd', 3: 'basis' },
      },
      {
        id: 'gd-loops',
        onderwerp: 'gd',
        concept: 'loops',
        bloom: 'toepassen',
        niveau: { 1: 'gevorderd', 3: 'expert' },
      },
    ]);
  });

  it('meldt alle fouten tegelijk, met de naam van het bestand', () => {
    const fout = {
      ...goed,
      concepten: [
        { id: 'gd-groups', onderwerp: 'gd', concept: 'groups', 1: 'gevorderd' },
        { id: 'gd-groups', onderwerp: 'x', concept: '', 1: 'moeilijk', 3: 'basis' },
        { id: 'gd-tweens', onderwerp: 'gd', concept: 'tweens', 1: 'basis', 3: 'basis', 4: 'basis' },
        { id: 'gd-json', onderwerp: 'gd', concept: 'JSON', 1: 'basis', 3: null, bloom: 'weten' },
      ],
    };
    let melding = '';
    try {
      leesLeerdoelen(fout, 'godot/src/leerdoelen.json');
    } catch (e) {
      melding = (e as Error).message;
    }
    expect(melding).toContain('godot/src/leerdoelen.json');
    expect(melding).toContain("concept 'gd-groups': niveau '3' ontbreekt");
    // null is wel een waarde: dat concept hoort niet bij dat niveau.
    expect(melding).not.toContain("concept 'gd-json': niveau");
    expect(melding).toContain("concept 'gd-groups' staat er twee keer");
    expect(melding).toContain("onbekend onderwerp 'x'");
    expect(melding).toContain('concept (de tekst) ontbreekt');
    expect(melding).toContain("'moeilijk' bij 1");
    // Een niveau dat de cursus niet heeft: een tikfout in een kolom valt op.
    expect(melding).toContain("concept 'gd-tweens': onbekend veld '4'");
    expect(melding).toContain("onbekende denkvaardigheid 'weten'");
  });

  it('zet expert niet in de cijfertabel, en weet welke niveaus expert hebben', () => {
    // Een kolom Expert met dezelfde cijfers als gevorderd suggereerde dat
    // expert een hoger cijfer gaf. De pagina van een niveau met expert zegt
    // nu waar expert voor is.
    const metExpert = leesLeerdoelen(goed);
    expect(cijferKolommen(metExpert).map((m) => m.id)).toEqual([
      'niet-aan-basis',
      'basis',
      'gevorderd',
    ]);
    expect(heeftExpert(metExpert)).toBe(true);
    expect(heeftExpert(metExpert, '3')).toBe(true);
    expect(heeftExpert(metExpert, '1')).toBe(false);
    const web = join(ROOT, siteDir('web'), 'src', 'leerdoelen.json');
    expect(heeftExpert(leesLeerdoelen(JSON.parse(readFileSync(web, 'utf8'))))).toBe(false);
  });

  it('zegt in de cijfertabel en op een niveau met expert waar expert voor is', () => {
    const uitleg = 'vooral om te laten zien dat je meer kunt dan het lesmateriaal';
    const lees = (naam: string) =>
      readFileSync(join(ROOT, 'packages/shared/components/Leerdoelen', naam), 'utf8').replace(
        /\s+/g,
        ' ',
      );
    expect(lees('Bloom.tsx')).toContain(uitleg);
    const niveau = lees('NiveauPagina.tsx');
    expect(niveau).toContain('heeftExpert(leerdoelen, niveau)');
    expect(niveau).toContain(uitleg);
  });

  it('noemt alleen de moeilijkheden die de cursus gebruikt', () => {
    // Het overzicht van web noemde expert, terwijl web geen expertconcepten heeft.
    expect(moeilijkhedenTekst(leesLeerdoelen(goed))).toBe('basis, gevorderd of expert');
    const zonderExpert = { ...goed, concepten: [goed.concepten[0]] };
    expect(moeilijkhedenTekst(leesLeerdoelen(zonderExpert))).toBe('basis of gevorderd');
    const web = join(ROOT, siteDir('web'), 'src', 'leerdoelen.json');
    expect(moeilijkhedenTekst(leesLeerdoelen(JSON.parse(readFileSync(web, 'utf8'))))).toBe(
      'basis of gevorderd',
    );
  });

  it('weigert een onbekend niveau, geen niveaus, of niveaus door elkaar', () => {
    expect(() => leesLeerdoelen({ ...goed, niveaus: [] })).toThrow(/minstens één niveau/);
    expect(() => leesLeerdoelen({ ...goed, niveaus: ['start'] })).toThrow(
      'onbekend niveau "start" (wel: 1, 2, 3, 4)',
    );
    expect(() => leesLeerdoelen({ ...goed, niveaus: ['3', '1'] })).toThrow(
      'zet de niveaus op volgorde: 1, 3',
    );
  });
});

describe('een niveau met een tentamen', () => {
  // Algoritmiek sluit niveau 2 af met een papieren tentamen, niet met een
  // project. Daar is een concept niet basis of gevorderd: er geldt een lijst
  // manieren waarop je het moet kennen (uitleggen, stellingen, aanvullen …),
  // en per manier is er een les waar je hem oefent.
  const manier = (id: string, lessen: string[]) => ({
    id,
    label: id,
    uitleg: `je kunt ${id}`,
    vraagtype: `type ${id}`,
    lessen,
  });
  const tentamen = {
    niveau: '2',
    vorm: 'Een papieren tentamen.',
    bron: '/bronnen/toetsing',
    manieren: [manier('begrijpen', ['concept', 'spel']), manier('aanvullen', ['bouwen/'])],
    onderwerpen: { zoeken: 'Van deze algoritmes ken je alles.' },
  };
  const met = (concepten: unknown[], extra: object = {}) =>
    leesLeerdoelen({
      niveaus: ['1', '2'],
      onderwerpen: [{ id: 'zoeken', label: 'Zoeken' }],
      concepten,
      tentamen: { ...tentamen, ...extra },
    });
  const rij = (id: string, manieren: unknown, les: unknown = `${id}/concept`) => ({
    id,
    onderwerp: 'zoeken',
    concept: id,
    1: 'basis',
    2: manieren,
    les,
  });

  it('leest per concept de manieren op het tentamen-niveau, en de moeilijkheid op de andere', () => {
    const l = met([rij('binair', ['begrijpen', 'aanvullen']), rij('dijkstra-papier', [])]);
    expect(l.concepten[0]).toMatchObject({
      niveau: { 1: 'basis' },
      manieren: ['begrijpen', 'aanvullen'],
    });
    expect(l.concepten[1].manieren).toEqual([]);
    expect(l.tentamen?.onderwerpen.zoeken).toBe('Van deze algoritmes ken je alles.');
    expect(projectNiveaus(l).map((n) => n.id)).toEqual(['1']);
  });

  it('weigert een onbekende of dubbele manier, en een moeilijkheid op het tentamen-niveau', () => {
    expect(() => met([rij('a', ['raden'])])).toThrow(/bij 2 \(het tentamen\) een lijst manieren/);
    expect(() => met([rij('a', 'basis')])).toThrow(/een lijst manieren/);
    expect(() => met([rij('a', ['begrijpen', 'begrijpen'])])).toThrow(/staat een manier twee keer/);
  });

  it('eist een les uit de eigen cursus bij een concept met manieren', () => {
    expect(() =>
      met([rij('a', ['begrijpen'], 'site:python/docs/basis/jij-als-variabele')]),
    ).toThrow(/met manieren hoort een les uit de eigen cursus/);
    expect(() => met([{ ...rij('a', ['begrijpen']), les: undefined }])).toThrow(
      /met manieren hoort een les/,
    );
  });

  it('weigert een tentamen op een onbekend niveau, zonder manieren of met een bron buiten vakdidactiek', () => {
    expect(() => met([rij('a', [])], { niveau: '4' })).toThrow(/niveau '4' staat niet in niveaus/);
    expect(() => met([rij('a', [])], { manieren: [] })).toThrow(/minstens één manier/);
    expect(() => met([rij('a', [])], { bron: 'https://slo.nl/x.pdf' })).toThrow(
      /bron is het pad van een pagina bij vakdidactiek/,
    );
    expect(() => met([rij('a', [])], { onderwerpen: { weg: 'x' } })).toThrow(
      /onbekend onderwerp 'weg'/,
    );
  });

  it('koppelt per manier de eerste les die in de map van het concept bestaat', () => {
    const docs = [
      { id: 'hanoi/spel', title: 'Het spel', permalink: '/a/docs/hanoi/spel' },
      {
        id: 'hanoi/bouwen/basisgeval',
        title: 'Bouwsteen 2',
        permalink: '/a/b2',
        sidebarPosition: 5,
      },
      { id: 'hanoi/bouwen/een-zet', title: 'Bouwsteen 1', permalink: '/a/b1', sidebarPosition: 4 },
    ];
    const l = plugin.koppelLessen(
      met([rij('hanoi', ['begrijpen', 'aanvullen'], 'hanoi/spel')]),
      docs,
    );
    expect(l.concepten[0].oefenen).toEqual({
      begrijpen: { id: 'hanoi/spel', titel: 'Het spel', pad: '/a/docs/hanoi/spel' },
      aanvullen: { id: 'hanoi/bouwen/een-zet', titel: 'Bouwsteen 1', pad: '/a/b1' },
    });
    expect(() =>
      plugin.koppelLessen(met([rij('hanoi', ['aanvullen'], 'hanoi/spel')]), docs.slice(0, 1)),
    ).toThrow("concept 'hanoi': geen les voor 'aanvullen' in hanoi/ (gezocht: bouwen/)");
  });

  it('linkt een les in een andere cursus via de registry, zonder hem in de eigen docs te zoeken', () => {
    const l = plugin.koppelLessen(
      met([rij('variabelen', [], 'site:python/docs/basis/jij-als-variabele')]),
      [],
    );
    expect(l.concepten[0].lessen).toEqual([
      {
        id: 'site:python/docs/basis/jij-als-variabele',
        titel: 'variabelen (cursus Python)',
        pad: 'https://informatica.coderius.nl/python/docs/basis/jij-als-variabele',
        extern: true,
      },
    ]);
  });

  it('heeft geen vergelijking als er maar één niveau met een project is', () => {
    const l = met([rij('a', [])]);
    const paden = plugin.routes('/a/', l).map((r: { path: string }) => r.path);
    expect(paden).toEqual(['/a/leerdoelen', '/a/leerdoelen/niveau-1', '/a/leerdoelen/niveau-2']);
  });

  for (const site of MET_LEERDOELEN) {
    const bestand = join(ROOT, siteDir(site.id), 'src', 'leerdoelen.json');
    const data = JSON.parse(readFileSync(bestand, 'utf8'));
    if (!data.tentamen) continue;
    it(`${site.id}: de bron van het tentamen staat bij vakdidactiek, met een tip`, () => {
      const didactiek = join(ROOT, siteDir('didactiek'));
      const slug = data.tentamen.bron.replace(/^\/bronnen\//, '');
      expect(bestaat(join(didactiek, 'docs', `${slug}.md`)), `docs/${slug}.md`).toBe(true);
      const tips = readFileSync(join(didactiek, 'src', 'data', 'tips.ts'), 'utf8');
      expect(tips).toContain(`detailPad: '${data.tentamen.bron}'`);
    });
  }
});

describe('een niveau met projecten', () => {
  // Algoritmiek, niveau 1: de onderwerpen zijn de projecten van CS50 AI.
  // Twee maakt iedereen, voor basis kies je er één bij, en voor gevorderd
  // nog één. Eerst was de keuze alleen voor gevorderd (twee erbij).
  // Eerst stonden de oefenprojecten van de route als leerdoel naast één rij
  // "drie projecten van CS50 AI", en was niet te zien waar het om ging.
  const rij = (id: string, onderwerp: string, m: unknown, gebruiktIn?: unknown) => ({
    id,
    onderwerp,
    concept: id,
    1: m,
    les: `${onderwerp}/${id}`,
    ...(gebruiktIn === undefined ? {} : { gebruiktIn }),
  });
  const basis = {
    niveaus: ['1'],
    onderwerpen: [
      { id: 'py', label: 'Python' },
      { id: 'shop', label: 'Shopping' },
      { id: 'ttt', label: 'Tic-Tac-Toe' },
      { id: 'nim', label: 'Nim' },
      { id: 'traffic', label: 'Traffic' },
    ],
    concepten: [
      rij('lijst', 'py', 'basis', ['shop', 'nim']),
      rij('csv', 'shop', 'basis'),
      rij('minimax', 'ttt', 'basis'),
      rij('beloning', 'nim', 'gevorderd'),
      rij('lagen', 'traffic', 'gevorderd'),
    ],
  };
  const projectRijen = basis.concepten.slice(1);
  const projecten = {
    niveau: '1',
    inleiding: 'Je maakt projecten.',
    basis: ['shop', 'ttt'],
    keuze: { onderwerpen: ['nim', 'traffic'], basis: 1, gevorderd: 1, dubbel: ['traffic'] },
    start: { shop: 'shop/aan-de-slag' },
  };
  const met = (extra: object = {}, data: object = {}) =>
    leesLeerdoelen({ ...basis, ...data, projecten: { ...projecten, ...extra } });

  it('verdeelt het niveau in basisprojecten, keuzeprojecten en de rest', () => {
    const p = projectenOpNiveau(met(), '1');
    expect(p?.basis.map((b) => b.onderwerp.label)).toEqual(['Shopping', 'Tic-Tac-Toe']);
    expect([p?.keuze?.basis, p?.keuze?.gevorderd]).toEqual([1, 1]);
    expect(p?.keuze?.projecten.map((b) => [b.onderwerp.label, b.dubbel])).toEqual([
      ['Nim', false],
      ['Traffic', true],
    ]);
    expect(p?.overig.map((o) => o.onderwerp.label)).toEqual(['Python']);
    expect(p?.basis[0].start).toEqual({ id: 'shop/aan-de-slag' });
    expect(p?.basis[1].start).toBeNull();
  });

  it('hulp is een deel van een zin: zonder leesteken aan het eind', () => {
    expect(projectenOpNiveau(met(), '1')?.hulp).toBeNull();
    const hulp = 'de lessen van fase A tot en met F';
    expect(projectenOpNiveau(met({ hulp }), '1')?.hulp).toBe(hulp);
    for (const fout of ['de lessen van fase A.', 'de lessen:', 'de lessen,', '  ', 3]) {
      expect(() => met({ hulp: fout })).toThrow(/hulp/);
    }
    // Een eigennaam vooraan mag: de pagina zet zelf een hoofdletter.
    expect(() => met({ hulp: 'CS50 en de lessen van fase A' })).not.toThrow();
  });

  it('route is de pagina met de weg naar de projecten, en de plugin zoekt hem op', () => {
    expect(projectenOpNiveau(met(), '1')?.route).toBeNull();
    expect(projectenOpNiveau(met({ route: 'route' }), '1')?.route).toEqual({ id: 'route' });
    expect(() => met({ route: '/docs/route' })).toThrow('route is een les');
    const docs = [
      { id: 'route', title: 'De route', permalink: '/a/docs/route' },
      { id: 'shop/aan-de-slag', title: 'Aan de slag', permalink: '/a/docs/shop/aan-de-slag' },
      ...basis.concepten.map((c) => ({ id: c.les, title: c.id, permalink: `/a/docs/${c.les}` })),
    ];
    expect(plugin.koppelLessen(met({ route: 'route' }), docs).projecten.route).toEqual({
      id: 'route',
      titel: 'De route',
      pad: '/a/docs/route',
    });
    expect(() => plugin.koppelLessen(met({ route: 'weg' }), docs)).toThrow(
      "projecten.route: les 'weg' bestaat niet",
    );
  });

  it('een fout in de projecten zelf geeft geen rij meldingen over gebruiktIn', () => {
    // Met `basis: "shop"` (geen lijst) kreeg elke rij er een melding bij die
    // niet waar was: "gebruiktIn noemt 'shop', en dat is geen project".
    const meldingen = (extra: object, data: object = {}) => {
      try {
        met(extra, data);
        return [];
      } catch (e) {
        return (e as Error).message.split('\n').slice(1);
      }
    };
    expect(meldingen({ basis: 'shop' })).toEqual([
      '- projecten: basis is een lijst onderwerpen: de projecten die iedereen maakt',
    ]);
    expect(meldingen({ keuze: [] }).filter((m) => m.includes('gebruiktIn'))).toEqual([]);
    expect(meldingen({ niveau: '3' }).filter((m) => m.includes('gebruiktIn'))).toEqual([]);
    // En een ongeldige lijst geeft één melding, niet ook nog "ontbreekt".
    expect(
      meldingen({}, { concepten: [rij('lijst', 'py', 'basis', []), ...projectRijen] }),
    ).toEqual(["- concept 'lijst': gebruiktIn is een lijst projecten (onderwerp-id's)"]);
  });

  it('een ander niveau, of een cursus zonder projecten, heeft ze niet', () => {
    expect(projectenOpNiveau(met(), '2')).toBeNull();
    const zonder = { ...basis, concepten: [rij('lijst', 'py', 'basis'), ...projectRijen] };
    expect(projectenOpNiveau(leesLeerdoelen(zonder), '1')).toBeNull();
  });

  it('een concept buiten de projecten zegt in welke projecten je het gebruikt', () => {
    // Python stond als één blok "gebruik je in elk project" bij de projecten,
    // terwijl de while-loop in geen van de twee verplichte projecten zit en
    // dictionaries niet in Tic-Tac-Toe. Elke rij noemt nu zijn projecten, en
    // elk project krijgt de rijen die het gebruikt.
    const p = projectenOpNiveau(met(), '1');
    const gedeeld = (naam: string) =>
      [...(p?.basis ?? []), ...(p?.keuze?.projecten ?? [])]
        .find((x) => x.onderwerp.label === naam)
        ?.gedeeld.map((c) => c.id);
    expect(gedeeld('Shopping')).toEqual(['lijst']);
    expect(gedeeld('Nim')).toEqual(['lijst']);
    expect(gedeeld('Tic-Tac-Toe')).toEqual([]);
    expect(gedeeld('Traffic')).toEqual([]);

    const py = (gebruiktIn?: unknown) => ({
      concepten: [rij('lijst', 'py', 'basis', gebruiktIn), ...projectRijen],
    });
    expect(() => met({}, py())).toThrow("concept 'lijst': gebruiktIn ontbreekt");
    expect(() => met({}, py(['shop', 'weg']))).toThrow("gebruiktIn noemt 'weg'");
    expect(() => met({}, py(['py']))).toThrow("gebruiktIn noemt 'py', en dat is geen project");
    expect(() => met({}, py([]))).toThrow('gebruiktIn is een lijst projecten');
    expect(() => met({}, py('shop'))).toThrow('gebruiktIn is een lijst projecten');
    expect(() => met({}, py(['shop', 'shop']))).toThrow('staat een project twee keer');
    // Een concept van een project hoort bij dat project, niet bij een lijst.
    expect(() =>
      met(
        {},
        {
          concepten: [
            basis.concepten[0],
            rij('csv', 'shop', 'basis', ['ttt']),
            ...projectRijen.slice(1),
          ],
        },
      ),
    ).toThrow("concept 'csv': gebruiktIn hoort niet bij een concept van een project");
    // Zonder projecten zegt het veld niets.
    expect(() => leesLeerdoelen(basis)).toThrow(
      "concept 'lijst': gebruiktIn kan alleen met projecten",
    );
  });

  it('de moeilijkheid van een rij volgt het project', () => {
    // Anders zegt het bestand (en coderius.nl, dat alleen de rijen telt)
    // iets anders dan de pagina.
    const anders = (id: string, m: string) => ({
      concepten: basis.concepten.map((c) => (c.id === id ? { ...c, 1: m } : c)),
    });
    expect(() => met({}, anders('csv', 'gevorderd'))).toThrow(
      "concept 'csv' hoort bij het basisproject 'shop', maar is gevorderd op niveau 1",
    );
    expect(() => met({}, anders('beloning', 'basis'))).toThrow(
      "concept 'beloning' hoort bij het keuzeproject 'nim', maar is basis op niveau 1",
    );
    expect(() => met({}, anders('lagen', 'expert'))).not.toThrow();
  });

  it('weigert een onbekend project, een dubbel project en een aantal dat niet kan', () => {
    expect(() => met({ basis: ['shop', 'weg'] })).toThrow("onbekend onderwerp 'weg'");
    expect(() => met({ basis: ['shop', 'ttt', 'nim'] })).toThrow(
      "project 'nim' staat er twee keer",
    );
    // Nim en Traffic, en Traffic telt dubbel: samen hoogstens drie. Met één
    // voor basis blijven er twee over voor gevorderd.
    const keuze = (k: object) =>
      met({ keuze: { onderwerpen: ['nim', 'traffic'], dubbel: ['traffic'], ...k } });
    expect(() => keuze({ basis: 1, gevorderd: 3 })).toThrow(
      'gevorderd is een geheel getal van 1 tot en met 2',
    );
    expect(() => keuze({ basis: 0, gevorderd: 3 })).not.toThrow();
    expect(() => keuze({ basis: 1, gevorderd: 0 })).toThrow('gevorderd is een geheel getal');
    expect(() => keuze({ basis: 3, gevorderd: 1 })).toThrow(
      'na 3 voor basis blijft er geen project over voor gevorderd',
    );
    expect(() => keuze({ basis: -1, gevorderd: 1 })).toThrow('basis is een geheel getal vanaf 0');
    // Zonder basis erbij: de keuze is dan alleen voor gevorderd.
    expect(projectenOpNiveau(keuze({ gevorderd: 2 }), '1')?.keuze?.basis).toBe(0);
    expect(() =>
      met({ keuze: { onderwerpen: ['nim'], gevorderd: 1, dubbel: ['traffic'] } }),
    ).toThrow('dubbel noemt projecten uit onderwerpen');
    // De oude vorm (de keuze alleen voor gevorderd, met een aantal) bestaat niet meer.
    expect(() => met({ gevorderd: { aantal: 2, onderwerpen: ['nim'] } })).toThrow(
      "onbekend veld 'gevorderd'",
    );
    expect(() => met({ start: { py: 'py/les' } })).toThrow("start: 'py' is geen project");
    expect(() => met({ start: { shop: '/docs/shop' } })).toThrow("bij 'shop' een les");
    expect(() => met({ extra: 1 })).toThrow("onbekend veld 'extra'");
    expect(() => met({ niveau: '3' })).toThrow("niveau '3' staat niet in niveaus");
  });

  it('een project zonder concept op het niveau is een fout', () => {
    expect(() =>
      met({}, { concepten: basis.concepten.filter((c) => c.onderwerp !== 'ttt') }),
    ).toThrow("project 'ttt' heeft geen concept op niveau 1");
  });

  it('de plugin zoekt bij een project de les op waar je begint', () => {
    const docs = [
      {
        id: 'shop/aan-de-slag',
        title: 'Aan de slag met Shopping',
        permalink: '/a/docs/shop/aan-de-slag',
      },
      ...basis.concepten.map((c) => ({ id: c.les, title: c.id, permalink: `/a/docs/${c.les}` })),
    ];
    expect(plugin.koppelLessen(met(), docs).projecten.start).toEqual({
      shop: {
        id: 'shop/aan-de-slag',
        titel: 'Aan de slag met Shopping',
        pad: '/a/docs/shop/aan-de-slag',
      },
    });
    expect(() => plugin.koppelLessen(met({ start: { shop: 'shop/weg' } }), docs)).toThrow(
      "projecten.start 'shop': les 'shop/weg' bestaat niet",
    );
  });
});

describe('kolommenVoorOnderwerp: de kolommen van een tabel op een niveau', () => {
  const l = leesLeerdoelen({
    niveaus: ['1'],
    onderwerpen: [
      { id: 'py', label: 'Python' },
      { id: 'ml', label: 'Machine learning' },
    ],
    concepten: [
      { id: 'py-a', onderwerp: 'py', concept: 'a', 1: 'basis' },
      { id: 'ml-a', onderwerp: 'ml', concept: 'b', 1: 'gevorderd' },
      { id: 'ml-b', onderwerp: 'ml', concept: 'c', 1: 'expert' },
    ],
  });
  const kolommen = (onderwerp: string) =>
    kolommenVoorOnderwerp(
      l,
      '1',
      l.concepten.filter((c) => c.onderwerp === onderwerp),
    );

  it('expert alleen bij het onderwerp dat een expert-concept heeft', () => {
    // Bij algoritmes stond bij Python een lege kolom Expert, omdat Traffic
    // van CS50 expert is.
    expect(kolommen('ml')).toEqual(['basis', 'gevorderd', 'expert']);
    expect(kolommen('py')).toEqual(['basis', 'gevorderd']);
  });

  it('basis en gevorderd staan er als het niveau ze heeft, ook als het onderwerp ze mist', () => {
    // Een lege kolom gevorderd zegt de leerling iets: hier is nog niets op dat niveau.
    expect(kolommen('ml')).toContain('basis');
    expect(kolommen('py')).toContain('gevorderd');
  });

  it('wordt door de niveaupagina gebruikt', () => {
    const niveau = readFileSync(join(__dirname, 'components', 'Leerdoelen', 'Niveau.tsx'), 'utf8');
    expect(niveau).toContain('kolommenVoorOnderwerp(leerdoelen, niveau, rijen)');
  });
});

describe('onderwerpenOpNiveau: wat op de pagina van een niveau staat', () => {
  it('laat een onderwerp zonder concept op dat niveau weg', () => {
    // Fullstack niveau 3 gaf een lege tabel FastAPI, en niveau 1 drie lege
    // tabellen voor de onderwerpen van niveau 3.
    const l = leesLeerdoelen({
      niveaus: ['1', '3'],
      onderwerpen: [
        { id: 'api', label: 'FastAPI' },
        { id: 'lx', label: 'Linux' },
      ],
      concepten: [
        { id: 'api-a', onderwerp: 'api', concept: 'a', 1: 'basis', 3: null },
        { id: 'lx-a', onderwerp: 'lx', concept: 'b', 1: null, 3: 'gevorderd' },
      ],
    });
    const op = (n: string) =>
      onderwerpenOpNiveau(l, n).map((o) => [o.onderwerp.id, o.concepten.map((c) => c.id)]);
    expect(op('1')).toEqual([['api', ['api-a']]]);
    expect(op('3')).toEqual([['lx', ['lx-a']]]);
  });

  it('op het tentamen telt een concept met manieren mee, en valt alleen null af', () => {
    // Algoritmes kreeg een niveau 1 naast het tentamen van niveau 2. De
    // tentamenpagina toonde elke rij, ook de projecten van niveau 1 met null
    // op niveau 2: een kop Machine learning op de pagina van het tentamen.
    const l = leesLeerdoelen({
      niveaus: ['1', '2'],
      tentamen: {
        niveau: '2',
        vorm: 'Op papier.',
        bron: '/bronnen/toetsing-domein-b',
        manieren: [
          {
            id: 'begrijpen',
            label: 'Begrijpen',
            uitleg: 'Uitleggen.',
            vraagtype: 'Type 1',
            lessen: ['concept'],
          },
        ],
      },
      onderwerpen: [
        { id: 'python', label: 'Python' },
        { id: 'ml', label: 'Machine learning' },
        { id: 'zoeken', label: 'Zoeken' },
      ],
      concepten: [
        { id: 'lijsten', onderwerp: 'python', concept: 'Lijsten', 1: 'basis', 2: [] },
        { id: 'tuples', onderwerp: 'python', concept: 'Tuples', 1: 'basis', 2: null },
        { id: 'ml-chatbot', onderwerp: 'ml', concept: 'Een chatbot', 1: 'basis', 2: null },
        {
          id: 'lineair',
          onderwerp: 'zoeken',
          concept: 'Lineair zoeken',
          1: null,
          2: ['begrijpen'],
          les: 'lineair/concept',
        },
      ],
    });
    const op = (n: string) =>
      onderwerpenOpNiveau(l, n).map((o) => [o.onderwerp.id, o.concepten.map((c) => c.id)]);
    expect(op('2')).toEqual([
      ['python', ['lijsten']],
      ['zoeken', ['lineair']],
    ]);
    expect(op('1')).toEqual([
      ['python', ['lijsten', 'tuples']],
      ['ml', ['ml-chatbot']],
    ]);
  });

  it('de pagina van een niveau en die van het tentamen gebruiken hem', () => {
    const bron = (c: string) =>
      readFileSync(join(__dirname, 'components', 'Leerdoelen', `${c}.tsx`), 'utf8');
    expect(bron('Niveau')).toContain('onderwerpenOpNiveau(leerdoelen, niveau)');
    expect(bron('Tentamen')).toContain('onderwerpenOpNiveau(leerdoelen, tentamen.niveau)');
  });
});

describe('overgang en verschillen: waar de niveaus verschillen', () => {
  type M = 'basis' | 'gevorderd' | 'expert' | null;
  const rij = (n1: M, n3: M, n4: M) => ({ niveau: { 1: n1, 3: n3, 4: n4 } });

  it('zegt per overgang wat er met een concept gebeurt', () => {
    expect(overgang(rij('basis', 'gevorderd', null), '1', '3')).toBe('moeilijker');
    expect(overgang(rij('gevorderd', 'basis', null), '1', '3')).toBe('makkelijker');
    expect(overgang(rij(null, 'basis', null), '1', '3')).toBe('nieuw');
    expect(overgang(rij('basis', null, null), '1', '3')).toBe('weg');
    expect(overgang(rij('basis', 'basis', null), '1', '3')).toBeNull();
    // Robotica: continue op niveau 1 en 4, niet op 3. Per overgang is dat
    // twee keer een verschil; de cel van niveau 4 zegt "weer erbij".
    expect(overgang(rij('gevorderd', null, 'gevorderd'), '3', '4')).toBe('nieuw');
  });

  it('groepeert de verschillen naar wat een concept wordt, niet naar makkelijker', () => {
    // Een concept dat op een hoger niveau basis wordt, verwacht je van iedereen:
    // "makkelijker" zou misleiden. De groepen heten dus naar wat het wordt.
    const l = leesLeerdoelen({
      niveaus: ['1', '3', '4'],
      onderwerpen: [{ id: 'gd', label: 'GDScript' }],
      concepten: [
        { id: 'a', onderwerp: 'gd', concept: 'a', 1: 'gevorderd', 3: 'basis', 4: 'basis' },
        { id: 'b', onderwerp: 'gd', concept: 'b', 1: 'basis', 3: 'expert', 4: 'expert' },
        { id: 'c', onderwerp: 'gd', concept: 'c', 1: null, 3: 'basis', 4: null },
        { id: 'd', onderwerp: 'gd', concept: 'd', 1: 'basis', 3: 'basis', 4: 'basis' },
      ],
    });
    const v = verschillen(l).map((o) => ({
      van: o.van.id,
      naar: o.naar.id,
      aantal: o.aantal,
      groepen: o.groepen.map((g) => [g.soort, g.concepten.map((x) => `${x.concept.id}:${x.was}`)]),
    }));
    expect(v).toEqual([
      {
        van: '1',
        naar: '3',
        aantal: 3,
        groepen: [
          ['erbij', ['c:null']],
          ['basis', ['a:gevorderd']],
          ['expert', ['b:basis']],
        ],
      },
      { van: '3', naar: '4', aantal: 1, groepen: [['valt-af', ['c:basis']]] },
    ]);
  });

  it('noemt een concept dat terugkomt weer erbij, met het niveau waar het eerder stond', () => {
    // Robotica: continue op niveau 1 en 4, niet op 3. Op niveau 4 stond het
    // onder "Erbij" en op de niveaupagina als "nieuw", alsof het er voor het
    // eerst was; de tabel zei al "weer erbij".
    const l = leesLeerdoelen({
      niveaus: ['1', '3', '4'],
      onderwerpen: [{ id: 'py', label: 'Python' }],
      concepten: [
        {
          id: 'continue',
          onderwerp: 'py',
          concept: 'continue',
          1: 'gevorderd',
          3: null,
          4: 'gevorderd',
        },
        { id: 'klasse', onderwerp: 'py', concept: 'klasse', 1: null, 3: null, 4: 'basis' },
      ],
    });
    const erbij = verschillen(l)[1].groepen.find((g) => g.soort === 'erbij');
    expect(
      erbij?.concepten.map((x) => [
        x.concept.id,
        x.eerder?.niveau.id ?? null,
        x.eerder?.moeilijkheid ?? null,
      ]),
    ).toEqual([
      ['continue', '1', 'gevorderd'],
      ['klasse', null, null],
    ]);
  });

  it('telt voor de pagina van een niveau apart wat erop staat en wat afvalt', () => {
    // Fullstack niveau 3 zei "53 concepten anders", terwijl er 29 op de
    // pagina een labeltje hadden: de 24 die afvallen staan er niet op.
    const l = leesLeerdoelen({
      niveaus: ['1', '3'],
      onderwerpen: [{ id: 'py', label: 'Python' }],
      concepten: [
        { id: 'a', onderwerp: 'py', concept: 'a', 1: 'gevorderd', 3: 'basis' },
        { id: 'b', onderwerp: 'py', concept: 'b', 1: 'basis', 3: null },
        { id: 'c', onderwerp: 'py', concept: 'c', 1: 'basis', 3: null },
        { id: 'd', onderwerp: 'py', concept: 'd', 1: 'basis', 3: 'basis' },
      ],
    });
    expect(verschilTelling(l, '3')).toMatchObject({ opPagina: 1, afgevallen: 2 });
    expect(verschilTelling(l, '3')?.van.id).toBe('1');
    expect(verschilTelling(l, '1')).toBeNull();
    const fullstack = leesLeerdoelen(
      JSON.parse(readFileSync(join(ROOT, siteDir('fullstack'), 'src', 'leerdoelen.json'), 'utf8')),
    );
    // Niveau 3 van fullstack heeft andere onderwerpen dan niveau 2: die
    // tellen als geheel, niet als 29 nieuwe en 24 afgevallen concepten.
    const t = verschilTelling(fullstack, '3');
    expect(t).toMatchObject({ opPagina: 0, afgevallen: 0 });
    expect(t?.nieuweOnderwerpen.map((o) => o.id)).toEqual(['linux', 'veiligheid', 'online']);
    expect(t?.weggevallenOnderwerpen.map((o) => o.id)).toEqual(['fastapi']);
  });

  it('telt een onderwerp dat begint of wegvalt als geheel', () => {
    // Op fullstack niveau 3 stond "nieuw" bij elke rij, omdat Linux,
    // Veiligheid en Online zetten daar beginnen.
    const l = leesLeerdoelen({
      niveaus: ['1', '2', '3'],
      onderwerpen: [
        { id: 'py', label: 'Python' },
        { id: 'web', label: 'Web' },
        { id: 'oud', label: 'Oud' },
      ],
      concepten: [
        { id: 'a', onderwerp: 'py', concept: 'a', 1: 'basis', 2: 'basis', 3: 'gevorderd' },
        { id: 'b', onderwerp: 'py', concept: 'b', 1: null, 2: null, 3: 'basis' },
        { id: 'c', onderwerp: 'web', concept: 'c', 1: null, 2: null, 3: 'basis' },
        // Terug na een niveau zonder web: dat blijft een eigen verschil.
        { id: 'd', onderwerp: 'web', concept: 'd', 1: 'basis', 2: null, 3: 'basis' },
        { id: 'e', onderwerp: 'oud', concept: 'e', 1: 'basis', 2: 'basis', 3: null },
      ],
    });
    const t = verschilTelling(l, '3');
    expect(t?.nieuweOnderwerpen.map((o) => o.id)).toEqual(['web']);
    expect(t?.weggevallenOnderwerpen.map((o) => o.id)).toEqual(['oud']);
    // a (anders), b (nieuw in een bestaand onderwerp) en d (weer erbij).
    expect(t).toMatchObject({ opPagina: 3, afgevallen: 0 });
    expect(opsomming(['Linux', 'Veiligheid', 'Online zetten'])).toBe(
      'Linux, Veiligheid en Online zetten',
    );
    expect(opsomming(['Linux'])).toBe('Linux');
  });

  it('slaat het tentamen-niveau over', () => {
    const algoritmes = leesLeerdoelen(
      JSON.parse(readFileSync(join(ROOT, siteDir('algorithms'), 'src', 'leerdoelen.json'), 'utf8')),
    );
    expect(verschillen(algoritmes)).toEqual([]);
  });
});

describe('de werkwoorden bij de denkvaardigheden', () => {
  // Docenten vonden analyseren, evalueren en creëren lastig uit elkaar te
  // houden. Integreren (concepten samen laten werken) is toepassen,
  // vergelijken is analyseren, en evalueren heeft alleen nog beoordelen:
  // opties afwegen tegen een norm en kiezen. Beredeneren, betogen en doceren
  // stonden er ook, en leken op uitleggen of op analyseren.
  const bij = (id: string) =>
    BLOOM.denkvaardigheden.find((d) => d.id === id)?.werkwoorden.map((w) => w.werkwoord);

  it('evalueren is alleen beoordelen, tegen een norm', () => {
    expect(bij('evalueren')).toEqual(['Beoordelen']);
    const beoordelen = BLOOM.denkvaardigheden.find((d) => d.id === 'evalueren')?.werkwoorden[0];
    expect(beoordelen?.voorbeeld).toMatch(/norm/);
  });

  it('integreren is toepassen, en vergelijken is analyseren', () => {
    expect(bij('toepassen')).toContain('Integreren');
    expect(bij('analyseren')).toContain('Vergelijken');
    expect(bij('analyseren')).not.toContain('Integreren');
  });

  it('elk werkwoord hoort bij één denkvaardigheid', () => {
    const alle = BLOOM.denkvaardigheden.flatMap((d) => d.werkwoorden.map((w) => w.werkwoord));
    expect(new Set(alle).size).toBe(alle.length);
  });

  it('elke denkvaardigheid zegt wat je doet, en analyseren, evalueren en creëren wat je oplevert', () => {
    for (const d of BLOOM.denkvaardigheden) expect(d.omschrijving.length).toBeGreaterThan(20);
    const levert = (id: string) =>
      BLOOM.denkvaardigheden.find((d) => d.id === id)?.omschrijving.match(/levert (.*?) op\b/)?.[1];
    expect([levert('analyseren'), levert('evalueren'), levert('creëren')]).toEqual([
      'een uitleg',
      'een keuze met een reden',
      'iets nieuws',
    ]);
  });
});

describe('cijfer volgens het beoordelingsblad', () => {
  it('is de tabel van het tabblad Beoordeling', () => {
    // Rij per denkvaardigheid: niet aan basis voldaan, basis, gevorderd.
    const blad: Record<string, [number, number, number]> = {
      onthouden: [1, 5, 5],
      begrijpen: [4, 6, 7],
      toepassen: [4, 6.5, 7.5],
      analyseren: [4, 6.5, 8],
      evalueren: [4, 6.5, 9],
      creëren: [4, 6.5, 10],
    };
    expect(BLOOM.denkvaardigheden.map((d) => d.id)).toEqual(Object.keys(blad));
    for (const [bloom, [niet, basis, gevorderd]] of Object.entries(blad)) {
      expect(cijferVoor(bloom, 'niet-aan-basis')).toBe(niet);
      expect(cijferVoor(bloom, 'basis')).toBe(basis);
      expect(cijferVoor(bloom, 'gevorderd')).toBe(gevorderd);
      // Expert heeft nog geen eigen kolom: hij telt als gevorderd.
      expect(cijferVoor(bloom, 'expert')).toBe(gevorderd);
    }
  });

  it('weigert een onbekende denkvaardigheid of moeilijkheid', () => {
    expect(() => cijferVoor('weten', 'basis')).toThrow(/denkvaardigheid/);
    // @ts-expect-error: geen moeilijkheid
    expect(() => cijferVoor('toepassen', 'moeilijk')).toThrow(/moeilijkheid/);
  });

  it('vult het sjabloon in, met een komma in het cijfer', () => {
    expect(cijferTekst(6.5)).toBe('6,5');
    expect(cijferTekst(5)).toBe('5,0');
    expect(sjabloonZin('toepassen', 'basis')).toBe(
      'Ik heb bij jou Bloom niveau toepassen gezien voor de moeilijkheid basis en daarbij hoort het cijfer 6,5.',
    );
    expect(sjabloonZin('creëren', 'expert')).toBe(
      'Ik heb bij jou Bloom niveau creëren gezien voor de moeilijkheid expert en daarbij hoort het cijfer 10,0.',
    );
    // "voor de moeilijkheid niet aan basis voldaan" was geen zin.
    expect(sjabloonZin('toepassen', 'niet-aan-basis')).toBe(
      'Ik heb bij jou Bloom niveau toepassen gezien, maar je voldoet nog niet aan basis, en daarbij hoort het cijfer 4,0.',
    );
  });

  it('noemt alleen bronnen die vakdidactiek uitlegt, met dezelfde paper', () => {
    // Een bron op de leerdoelen hoort bij een pagina op de didactiek-site,
    // met de paper en het jaar erin, en bij een tip in tips.ts.
    const didactiek = join(ROOT, siteDir('didactiek'));
    const tips = readFileSync(join(didactiek, 'src', 'data', 'tips.ts'), 'utf8');
    expect(BLOOM.bronnen.length).toBeGreaterThan(0);
    for (const bron of BLOOM.bronnen) {
      const slug = bron.didactiek.replace(/^\/bronnen\//, '');
      expect(bron.didactiek, bron.titel).toBe(`/bronnen/${slug}`);
      const pagina = readFileSync(join(didactiek, 'docs', `${slug}.md`), 'utf8');
      expect(pagina).toContain(bron.titel);
      expect(pagina).toContain(`${bron.auteurs}, D. R. (${bron.jaar})`);
      expect(pagina).toMatch(/\[Lees de paper \(DOI\)\]\(https:\/\/doi\.org\//);
      expect(pagina).toContain(`title: ${bron.didactiekLabel}`);
      expect(tips).toContain(`detailPad: '${bron.didactiek}'`);
      // Geen andere paper zonder citaat en beschrijving: elk jaartal op de
      // pagina is dat van de bron (eerst stond er "In 1956 publiceerden …").
      const jaren = new Set(pagina.match(/\b(?:19|20)\d{2}\b/g));
      expect([...jaren], slug).toEqual([String(bron.jaar)]);
    }
  });
});

describe('moeilijkheidVoorstel: de vuistregels', () => {
  const t = (used: number, total: number) => ({ used, total });
  const web = (html: number[], css: number[], js: number[]) => [
    { label: 'HTML', basis: t(html[0], 6), gevorderd: t(html[1], 1), expert: t(0, 0) },
    { label: 'CSS', basis: t(css[0], 3), gevorderd: t(css[1], 3), expert: t(0, 0) },
    { label: 'JavaScript', basis: t(js[0], 5), gevorderd: t(js[1], 7), expert: t(0, 0) },
  ];

  it('basis vraagt niets van een onderdeel zonder basisconcepten', () => {
    // Fullstack niveau 1 telt per groep; Accounts heeft alleen gevorderde
    // concepten en hoeft voor basis dus niets te hebben.
    const groepen = [
      { label: 'Routes', basis: t(1, 3), gevorderd: t(0, 0), expert: t(0, 1) },
      { label: 'Accounts', basis: t(0, 0), gevorderd: t(0, 3), expert: t(0, 0) },
    ];
    expect(moeilijkheidVoorstel(groepen).moeilijkheid).toBe('basis');
  });

  it('met gevorderdInGroepen vraagt gevorderd gevorderde concepten in meer groepen', () => {
    const play = (gehaald: number) => [
      { label: 'Python', basis: t(1, 5), gevorderd: t(1, 3), expert: t(0, 0) },
      {
        label: 'coderius-play',
        basis: t(1, 10),
        gevorderd: t(2, 11),
        expert: t(0, 3),
        gevorderdGroepen: { nodig: 2, gehaald },
      },
    ];
    expect(moeilijkheidVoorstel(play(1))).toEqual({
      moeilijkheid: 'basis',
      reden:
        'Bij elk onderwerp een concept op basis, maar bij "coderius-play" in 1 van de 2 groepen die nodig zijn een concept op gevorderd.',
    });
    expect(moeilijkheidVoorstel(play(2)).moeilijkheid).toBe('gevorderd');
  });

  it('gevorderd vraagt een gevorderd concept bij elk onderwerp', () => {
    expect(moeilijkheidVoorstel(web([3, 1], [2, 1], [2, 2])).moeilijkheid).toBe('gevorderd');
  });

  it('gevorderd in HTML en JavaScript maar niet in CSS is basis, en zegt waarom', () => {
    expect(moeilijkheidVoorstel(web([3, 1], [2, 0], [2, 2]))).toEqual({
      moeilijkheid: 'basis',
      reden: 'Bij elk onderwerp een concept op basis, maar bij "CSS" geen concept op gevorderd.',
    });
  });

  it('heel veel van hetzelfde concept telt één keer: alleen HTML is niet aan basis', () => {
    expect(moeilijkheidVoorstel(web([6, 0], [0, 0], [0, 0]))).toEqual({
      moeilijkheid: 'niet-aan-basis',
      reden: 'Geen concept toegepast bij "CSS" en "JavaScript".',
    });
  });

  it('een gevorderd concept telt ook voor basis', () => {
    expect(moeilijkheidVoorstel(web([0, 1], [0, 1], [0, 1])).moeilijkheid).toBe('gevorderd');
  });

  it('een onderwerp zonder concepten op een moeilijkheid telt daar niet mee', () => {
    const fullstack = [
      { label: 'FastAPI', basis: t(2, 8), gevorderd: t(1, 4), expert: t(1, 2) },
      { label: 'Database', basis: t(0, 0), gevorderd: t(1, 2), expert: t(0, 0) },
    ];
    // De reden noemt dan welke onderwerpen meetelden: "bij elk onderwerp"
    // klopte niet, want Database heeft geen expert.
    expect(moeilijkheidVoorstel(fullstack)).toEqual({
      moeilijkheid: 'expert',
      reden: 'Bij "FastAPI" een concept op expert.',
    });
  });

  it('fullstack niveau 3: expert alleen bij Online zetten, en dat zegt de reden', () => {
    const niveau3 = [
      { label: 'Linux', basis: t(1, 6), gevorderd: t(1, 4), expert: t(0, 0) },
      { label: 'Veiligheid', basis: t(1, 7), gevorderd: t(1, 2), expert: t(0, 0) },
      { label: 'Online zetten', basis: t(1, 3), gevorderd: t(1, 3), expert: t(0, 4) },
    ];
    expect(moeilijkheidVoorstel(niveau3)).toEqual({
      moeilijkheid: 'gevorderd',
      reden:
        'Bij elk onderwerp een concept op gevorderd, maar bij "Online zetten" geen concept op expert.',
    });
    niveau3[2].expert = t(1, 4);
    expect(moeilijkheidVoorstel(niveau3)).toEqual({
      moeilijkheid: 'expert',
      reden: 'Bij "Online zetten" een concept op expert.',
    });
  });

  it('zegt het als een niveau geen concepten heeft, in plaats van een lege lijst', () => {
    expect(moeilijkheidVoorstel([])).toEqual({
      moeilijkheid: 'niet-aan-basis',
      reden: 'Er zijn geen concepten voor dit niveau.',
    });
  });

  it('zonder expertconcepten in het niveau blijft gevorderd het hoogste', () => {
    expect(moeilijkheidVoorstel(web([1, 1], [1, 1], [1, 1])).reden).toBe(
      'Bij elk onderwerp een concept op gevorderd.',
    );
  });
});

describe('plugin en createConfig', () => {
  const leerdoelen = leesLeerdoelen({
    niveaus: ['1', '2', '3', '4'],
    onderwerpen: [{ id: 'gd', label: 'GDScript' }],
    concepten: [
      { id: 'gd-a', onderwerp: 'gd', concept: 'a', 1: 'basis', 2: 'basis', 3: 'basis', 4: 'basis' },
    ],
  });

  it('maakt het overzicht, een route per niveau en bij meer niveaus de vergelijking', () => {
    expect(plugin.routes('/godot/', leerdoelen).map((r: { path: string }) => r.path)).toEqual([
      '/godot/leerdoelen',
      '/godot/leerdoelen/vergelijken',
      '/godot/leerdoelen/niveau-1',
      '/godot/leerdoelen/niveau-2',
      '/godot/leerdoelen/niveau-3',
      '/godot/leerdoelen/niveau-4',
    ]);
    const een = { ...leerdoelen, niveaus: [leerdoelen.niveaus[0]] };
    expect(plugin.routes('/web/', een).map((r: { path: string }) => r.path)).toEqual([
      '/web/leerdoelen',
      '/web/leerdoelen/niveau-1',
    ]);
  });

  it('elk component van een route staat in de exports van het pakket', () => {
    const exports = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8')).exports;
    for (const route of plugin.routes('/x/', leerdoelen)) {
      const sleutel = route.component.replace('@coderius/shared', '.');
      expect(exports[sleutel], route.component).toBeDefined();
    }
  });

  describe('na de build', () => {
    let map = '';
    afterEach(() => {
      if (map) rmSync(map, { recursive: true, force: true });
      map = '';
      vi.restoreAllMocks();
    });

    it('stopt bij een fout bestand en schrijft anders leerdoelen.json in de build', async () => {
      map = mkdtempSync(join(tmpdir(), 'leerdoelen-'));
      const src = join(map, 'src');
      require('node:fs').mkdirSync(src);
      writeFileSync(join(src, 'leerdoelen.json'), '{"niveaus": []}');
      expect(() => plugin({ siteDir: map, baseUrl: '/x/' }, { siteId: 'x' })).toThrow(/niveau/);

      writeFileSync(
        join(src, 'leerdoelen.json'),
        JSON.stringify({
          niveaus: ['1'],
          onderwerpen: [{ id: 'a', label: 'A' }],
          concepten: [{ id: 'a-1', onderwerp: 'a', concept: 'één', 1: 'basis', les: 'a/een' }],
        }),
      );
      const p = plugin({ siteDir: map, baseUrl: '/x/' }, { siteId: 'x' });
      const routesGezien: { path: string; props?: { leerdoelen?: unknown } }[] = [];
      const docs = [{ id: 'a/een', title: 'Les één', permalink: '/x/docs/a/een' }];
      await p.allContentLoaded({
        allContent: {
          'docusaurus-plugin-content-docs': { default: { loadedVersions: [{ docs }] } },
        },
        actions: { addRoute: (r: (typeof routesGezien)[number]) => routesGezien.push(r) },
      });
      await p.postBuild({ outDir: map });
      const uit = JSON.parse(readFileSync(join(map, 'leerdoelen.json'), 'utf8'));
      expect(uit.cursus).toBe('x');
      // De les staat in de build met titel en adres, ook voor coderius.nl.
      expect(uit.concepten[0].lessen).toEqual([
        { id: 'a/een', titel: 'Les één', pad: '/x/docs/a/een' },
      ]);
      expect(routesGezien.map((r) => r.path)).toEqual(['/x/leerdoelen', '/x/leerdoelen/niveau-1']);
    });
  });

  describe('lessen per concept', () => {
    const met = (les: unknown) =>
      leesLeerdoelen({
        niveaus: ['1'],
        onderwerpen: [{ id: 'a', label: 'A' }],
        concepten: [{ id: 'a-1', onderwerp: 'a', concept: 'één', 1: 'basis', les }],
      });

    it('neemt een doc-id of een lijst daarvan', () => {
      expect(met('html-css/flexbox').concepten[0].lessen).toEqual([{ id: 'html-css/flexbox' }]);
      expect(met(['html-css/flexbox', 'html-css/css-grid']).concepten[0].lessen).toHaveLength(2);
    });

    it('weigert een pad, een bestandsnaam of een lege lijst', () => {
      for (const fout of ['/docs/html-css/flexbox', 'html-css/flexbox.mdx', [], 3]) {
        expect(() => met(fout), String(fout)).toThrow(/les moet een doc-id zijn/);
      }
    });

    it('zoekt titel en adres op, en stopt bij een les die niet bestaat', () => {
      const docs = [
        { id: 'html-css/flexbox', title: 'Flexbox', permalink: '/web/docs/html-css/flexbox' },
      ];
      expect(plugin.koppelLessen(met('html-css/flexbox'), docs).concepten[0].lessen).toEqual([
        { id: 'html-css/flexbox', titel: 'Flexbox', pad: '/web/docs/html-css/flexbox' },
      ]);
      expect(() => plugin.koppelLessen(met('html-css/weg'), docs)).toThrow(
        "concept 'a-1': les 'html-css/weg' bestaat niet",
      );
    });

    it('vindt lessen in elke docs-plugin, en per plugin in de nieuwste versie', () => {
      const allContent = {
        'docusaurus-plugin-content-docs': {
          default: {
            loadedVersions: [
              { isLast: false, docs: [{ id: 'oud', title: 'Oud', permalink: '/x/next/oud' }] },
              { isLast: true, docs: [{ id: 'a', title: 'A', permalink: '/x/docs/a' }] },
            ],
          },
          extra: { loadedVersions: [{ docs: [{ id: 'b', title: 'B', permalink: '/x/extra/b' }] }] },
        },
      };
      expect(
        plugin
          .docsVan(allContent)
          .map((d: { id: string; instantie: string }) => [d.instantie, d.id]),
      ).toEqual([
        ['default', 'a'],
        ['extra', 'b'],
      ]);
      expect(plugin.docsVan({})).toEqual([]);
    });

    it('kiest bij hetzelfde id in twee docs-plugins niet stil een van de twee', () => {
      // Robotica heeft een "intro" in lego_auto (het frame) en in golfbot. Een
      // Map op id hield stil de laatste, en dan wees "het frame bouwen" naar
      // de Golfbot.
      const docs = [
        {
          id: 'intro',
          title: 'Het frame',
          permalink: '/r/lego_auto/intro',
          instantie: 'lego_auto',
        },
        { id: 'intro', title: 'De Golfbot', permalink: '/r/golfbot/intro', instantie: 'golfbot' },
      ];
      expect(() => plugin.koppelLessen(met('intro'), docs)).toThrow(
        "les 'intro' staat in meer docs-plugins (lego_auto, golfbot); schrijf bijvoorbeeld 'lego_auto:intro'",
      );
      expect(plugin.koppelLessen(met('lego_auto:intro'), docs).concepten[0].lessen).toEqual([
        { id: 'lego_auto:intro', titel: 'Het frame', pad: '/r/lego_auto/intro' },
      ]);
      expect(() => plugin.koppelLessen(met('golf:intro'), docs)).toThrow(
        "les 'golf:intro' bestaat niet",
      );
      expect(() => met('site:python')).toThrow(/les moet een doc-id zijn/);
    });

    it('houdt twee lessen in dezelfde andere cursus uit elkaar in de linktekst', () => {
      // Robotica linkt "tuples / sets" naar twee lessen van de python-cursus;
      // twee keer "tuples / sets (cursus Python)" zei niet welke link waarheen
      // ging.
      const docs = [{ id: 'a/b', title: 'B', permalink: '/x/docs/a/b' }];
      const twee = plugin.koppelLessen(
        met(['site:python/docs/data/tuples', 'site:python/docs/data/sets']),
        docs,
      ).concepten[0].lessen;
      expect(twee.map((l: { titel: string }) => l.titel)).toEqual([
        'één (cursus Python, tuples)',
        'één (cursus Python, sets)',
      ]);
      const een = plugin.koppelLessen(met(['a/b', 'site:python/docs/data/tuples']), docs)
        .concepten[0].lessen;
      expect(een.map((l: { titel: string }) => l.titel)).toEqual(['B', 'één (cursus Python)']);
    });

    it('zegt het als de cursus geen docs heeft', () => {
      expect(() => plugin.koppelLessen(met('a/b'), [])).toThrow(/de cursus heeft geen docs/);
    });

    it('web heeft bij elk concept een les', () => {
      const web = join(ROOT, siteDir('web'), 'src', 'leerdoelen.json');
      const zonder = leesLeerdoelen(JSON.parse(readFileSync(web, 'utf8'))).concepten.filter(
        (c) => !c.lessen,
      );
      expect(zonder.map((c) => c.id)).toEqual([]);
    });
  });

  it('createConfig zet de plugin en de footerlink alleen bij een site met leerdoelen', () => {
    const { createConfig } = require('./config');
    const voetLinks = (config: {
      themeConfig: { footer: { links: { items: { to?: string }[] }[] } };
    }) => config.themeConfig.footer.links.flatMap((k) => k.items.map((i) => i.to));
    const plugins = (config: { plugins: unknown[] }) =>
      config.plugins.filter((p) => Array.isArray(p) && p[0] === plugin);

    vi.spyOn(process, 'cwd').mockReturnValue(join(ROOT, siteDir('web')));
    const web = createConfig({ siteId: 'web' });
    expect(voetLinks(web)).toContain('/leerdoelen');
    expect(plugins(web)).toEqual([[plugin, { siteId: 'web' }]]);

    vi.spyOn(process, 'cwd').mockReturnValue(join(ROOT, siteDir('python')));
    const python = createConfig({ siteId: 'python' });
    expect(voetLinks(python)).not.toContain('/leerdoelen');
    expect(plugins(python)).toEqual([]);
    vi.restoreAllMocks();
  });
});
