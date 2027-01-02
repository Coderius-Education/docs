import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hoofdstukSleutel, leesKlasCookie, pasKlasToe } from '@coderius/shared/klas';
import { DOCENTEN_SITES, SITES } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import sidebarManifest from './plugins/sidebar-manifest';
import { kaartTitel } from './theme/DocCard/Heading/titel';

// Klassen: build (sidebar-manifest.json) en browser (de sidebar-props) moeten
// dezelfde sleutel per hoofdstuk berekenen, anders verbergt een klas niets.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const les = (docId: string, label = docId) => ({
  type: 'link',
  docId,
  label,
  href: `/python/docs/${docId}`,
});
const categorie = (label: string, items: unknown[]) => ({ type: 'category', label, items });

describe('hoofdstukSleutel', () => {
  it('noemt een categorie naar de gedeelde map van de lessen erin', () => {
    expect(hoofdstukSleutel(categorie('Basis', [les('basis/intro'), les('basis/lussen')]))).toBe(
      'cat:basis',
    );
    // Geneste categorie: de gedeelde map van alles eronder.
    const genest = categorie('Tekst', [
      les('tekst/intro'),
      categorie('Strings', [les('tekst/strings/a'), les('tekst/strings/b')]),
    ]);
    expect(hoofdstukSleutel(genest)).toBe('cat:tekst');
  });

  it('valt terug op het label als de lessen geen map delen', () => {
    expect(hoofdstukSleutel(categorie('Losse Één', [les('a'), les('b')]))).toBe('cat:~losse-een');
  });

  it('rekent in de build-vorm (doc met id) hetzelfde als in de browser-vorm', () => {
    const build = categorie('Basis', [
      { type: 'doc', id: 'basis/intro' },
      { type: 'doc', id: 'basis/lussen' },
    ]);
    expect(hoofdstukSleutel(build)).toBe('cat:basis');
    expect(hoofdstukSleutel({ type: 'doc', id: 'intro' })).toBe('doc:intro');
    expect(hoofdstukSleutel({ type: 'ref', id: 'intro' })).toBe('doc:intro');
    expect(hoofdstukSleutel(les('intro'))).toBe('doc:intro');
    expect(hoofdstukSleutel({ type: 'link', href: 'https://x.nl', label: 'x' })).toBe(
      'link:https://x.nl',
    );
    expect(hoofdstukSleutel({ type: 'html', value: '<hr>' })).toBeNull();
  });
});

describe('pasKlasToe', () => {
  const items = [
    les('intro'),
    categorie('Basis', [les('basis/a')]),
    categorie('Tekst', [les('tekst/a')]),
    categorie('Klassen', [les('klassen/a')]),
  ];
  const labels = (lijst: { label: string }[]) => lijst.map((i) => i.label);

  it('verbergt en ordent, en zet onbekende hoofdstukken erachter', () => {
    const uit = pasKlasToe(items, {
      volgorde: ['cat:tekst', 'cat:basis', 'cat:bestaat-niet'],
      verborgen: ['cat:klassen'],
    });
    expect(labels(uit)).toEqual(['Tekst', 'Basis', 'intro']);
  });

  it('laat alles staan zonder instelling', () => {
    expect(pasKlasToe(items, undefined)).toBe(items);
    expect(labels(pasKlasToe(items, {}))).toEqual(['intro', 'Basis', 'Tekst', 'Klassen']);
  });

  it('raakt diepere lagen niet aan', () => {
    const uit = pasKlasToe(items, { verborgen: ['doc:basis/a'] });
    expect(uit[1]).toBe(items[1]);
  });
});

describe('leesKlasCookie', () => {
  it('leest alleen een geldige code', () => {
    expect(leesKlasCookie('theme=dark; cdx_klas=abcdef2345; x=1')).toBe('abcdef2345');
    expect(leesKlasCookie('cdx_klas=50%')).toBeNull();
    expect(leesKlasCookie('cdx_klas=<script>')).toBeNull();
    expect(leesKlasCookie('')).toBeNull();
    expect(leesKlasCookie('mijn_cdx_klas=abcdef2345')).toBeNull();
  });
});

describe('sidebar-manifest', () => {
  it('zet de verwerkte sidebars om met dezelfde sleutels als de browser', () => {
    const manifest = sidebarManifest.maakManifest({
      docs: [
        { id: 'intro', title: 'Introductie', permalink: '/python/docs/intro' },
        { id: 'basis/intro', title: 'Begin', permalink: '/python/docs/basis/intro' },
        { id: 'projecten/spel', title: 'Spel', permalink: '/python/docs/projecten/spel' },
      ],
      // python haalt de projecten uit de hoofd-sidebar (zonderProjecten).
      sidebars: {
        tutorialSidebar: [
          { type: 'doc', id: 'intro' },
          {
            type: 'category',
            label: 'Basis',
            link: { type: 'generated-index', permalink: '/python/docs/category/basis' },
            items: [{ type: 'doc', id: 'basis/intro', label: 'Eerste les' }],
          },
        ],
        projectenSidebar: [{ type: 'doc', id: 'projecten/spel' }],
      },
    });
    expect(manifest.sidebars.tutorialSidebar).toEqual([
      {
        key: 'doc:intro',
        type: 'doc',
        docId: 'intro',
        label: 'Introductie',
        href: '/python/docs/intro',
      },
      {
        key: 'cat:basis',
        type: 'category',
        label: 'Basis',
        href: '/python/docs/category/basis',
        items: [
          {
            key: 'doc:basis/intro',
            type: 'doc',
            docId: 'basis/intro',
            label: 'Eerste les',
            href: '/python/docs/basis/intro',
          },
        ],
      },
    ]);
    expect(manifest.sidebars.projectenSidebar[0].key).toBe('doc:projecten/spel');
  });
});

describe('klassen en de rest van de repo', () => {
  it('geen site swizzlet DocSidebarItems, DocCard/Heading of DocPaginator (dat schaduwt de wikkel)', () => {
    const fout: string[] = [];
    for (const vak of readdirSync(join(ROOT, 'sites'))) {
      const vakMap = join(ROOT, 'sites', vak);
      const mappen = existsSync(join(vakMap, 'src'))
        ? [vakMap]
        : readdirSync(vakMap).map((s) => join(vakMap, s));
      for (const site of mappen) {
        for (const deel of ['DocSidebarItems', 'DocCard', 'DocPaginator'])
          if (existsSync(join(site, 'src', 'theme', deel))) fout.push(`${site}: ${deel}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('een kaart op een overzichtspagina heeft geen emoji-icoon', () => {
    // De overzichtskaarten van ctf toonden het 📄 van Docusaurus. De wikkel
    // geeft de kop van de kaart geen icoon mee.
    const bron = readFileSync(
      join(ROOT, 'packages/shared/theme/DocCard/Heading/index.jsx'),
      'utf8',
    );
    expect(bron).toContain("from '@theme-init/DocCard/Heading'");
    expect(bron).toMatch(/icon=\{undefined\}/);
  });

  it('een kaart houdt het nummer uit zijn label', async () => {
    // Docusaurus telt een cijfer als emoji: van "3. Acties" (play) maakte hij
    // icoon "3" en titel ". Acties". Zonder icoon stond er ". Acties".
    const require = createRequire(join(ROOT, 'sites/informatica/play/package.json'));
    const lib = join(require.resolve('@docusaurus/theme-common'), '..');
    const { extractLeadingEmoji } = await import(
      pathToFileURL(join(lib, 'utils/emojiUtils.js')).href
    );
    const kaart = (label: string) => {
      const { emoji, rest } = extractLeadingEmoji(label);
      // Zoals DocCard: zonder emoji in het label het reserve-icoon.
      return kaartTitel({ label }, rest.trim(), emoji ?? '📄️');
    };
    // Tot en met Docusaurus 3.10.1 gaf dit '3'; 3.10.2 telt een cijfer niet
    // meer als emoji, en in de bundel staat een versie die nooit een emoji
    // vindt (geen-emoji.test.ts). De kaart toont in elk geval het hele label.
    expect(['3', null]).toContain(extractLeadingEmoji('3. Acties').emoji);
    // Ook als Docusaurus het cijfer er wel afhaalt, zoals 3.10.1 deed.
    expect(kaartTitel({ label: '3. Acties' }, '. Acties', '3')).toBe('3. Acties');
    expect(kaartTitel({ label: '#1 Bovenaan' }, '1 Bovenaan', '#')).toBe('#1 Bovenaan');
    expect(kaart('3. Acties')).toBe('3. Acties');
    expect(kaart('#1 Bovenaan')).toBe('#1 Bovenaan');
    expect(kaart('Voor de eerste keer Python?')).toBe('Voor de eerste keer Python?');
    expect(kaart('Acties')).toBe('Acties');
    // En de wikkel geeft die titel ook door, na {...props}: zonder die regel
    // bleef de titel van Docusaurus (". Acties") staan.
    const wikkel = readFileSync(
      join(ROOT, 'packages/shared/theme/DocCard/Heading/index.jsx'),
      'utf8',
    );
    expect(wikkel).toMatch(/import \{ kaartTitel \} from '\.\/titel'/);
    expect(wikkel).toMatch(
      /\{\.\.\.props\}[\s\S]*title=\{kaartTitel\(props\.item, props\.title, props\.icon\)\}/,
    );
  });

  it('geen cursuspad botst met een route van home', () => {
    // De delivery stuurt het eerste padsegment naar een site vóór home.
    const GERESERVEERD = new Set(['klas', 'vak', 'docent', 'privacy', '_app', '_cdx']);
    const botsend = [...SITES, ...DOCENTEN_SITES]
      .map((site) => site.path)
      .filter((pad) => GERESERVEERD.has(pad));
    expect(botsend).toEqual([]);
  });
});
