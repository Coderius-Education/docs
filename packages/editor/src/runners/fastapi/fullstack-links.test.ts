import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setPyodideLoader } from '@coderius/python-runner/PyodideProvider';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { BIBLIOTHEKEN, leesProjectHash } from '@coderius/shared/projectlink';
import { siteDir } from '@coderius/shared/sites';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sidebars from '../../../../../sites/informatica/fullstack/sidebars';
import { reeksen } from '../../../../../sites/informatica/fullstack/src/editorlink/projecten';
import { remarkEditorLinks } from '../../../../../sites/informatica/fullstack/src/editorlink/remark';
import type { OutputEvent } from '../types';
import { type FastApiRunner, createFastApiRunner } from './FastApiRunner';
import type { Stand } from './Paneel';

// Elke link "Open in de editor" in fullstack (src/editorlink) opent een
// project in de Online Editor: main.py uit de les met de templates en
// bestanden van dat moment. Hier draait elk zo'n project met de echte runner,
// zoals de leerling op Uitvoeren drukt, en gaat er een GET naar elk endpoint
// zonder plekhouder. Een template of map die de link vergat, gaf in de editor
// TemplateNotFound of "Directory 'static' does not exist".
//
// Een link onder een script uit Veiligheid (bezoeker.py) opent het project met
// het script open. Dat script draait hier naast de app, zoals de leerling op
// Draai bezoeker.py drukt: het mag niet missen wat het importeert of leest,
// en de app moet er zijn om op te antwoorden.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const DOCS = join(ROOT, siteDir('fullstack'), 'docs');
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');
const require = createRequire(import.meta.url);
const { mdxParser } = require(join(ROOT, 'packages/shared/plugins/werkvormen.js'));

interface Knoop {
  type: string;
  lang?: string;
  meta?: string | null;
  value?: string;
  children?: Knoop[];
}
const blokken = (k: Knoop): Knoop[] => [k, ...(k.children ?? []).flatMap(blokken)];
const bestanden = (map: string): string[] =>
  readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.mdx?$/.test(naam) ? [pad] : [];
  });

interface Link {
  les: string;
  naam: string;
  files: Record<string, string>;
  /** Het bestand dat open komt: een script naast de app, of main.py. */
  open: string;
}

async function links(): Promise<Link[]> {
  const parse = await mdxParser();
  const plugin = remarkEditorLinks({ docsDir: DOCS, sidebars: sidebars as never });
  const uit: Link[] = [];
  for (const pad of bestanden(DOCS)) {
    const bron = readFileSync(pad, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
    const tree = parse(bron) as Knoop;
    plugin(tree, { path: pad });
    for (const k of blokken(tree)) {
      const hash = /(?:^|\s)ide=(\S+)/.exec(k.meta ?? '')?.[1];
      if (!hash) continue;
      const project = leesProjectHash(hash, ['fastapi']);
      if (!project) throw new Error(`${pad}: een link zonder geldig project`);
      uit.push({
        les: pad.slice(DOCS.length + 1),
        naam: project.naam,
        // Wat de editor zelf ophaalt (htmx), komt hier van de cursus zelf.
        files: {
          ...project.files,
          ...Object.fromEntries(
            Object.entries(project.haal).map(([p, naam]) => [
              p,
              readFileSync(
                join(ROOT, siteDir(BIBLIOTHEKEN[naam].site), 'static', BIBLIOTHEKEN[naam].pad),
                'utf8',
              ),
            ]),
          ),
        },
        open: project.open,
      });
    }
  }
  return uit;
}

// Wat de les belooft dat een script laat zien, waar de les de zwakheid toont
// en hem pas daarna repareert. Met main.py van na de les zag de leerling meteen
// de veilige uitvoer, en dus nooit de zwakheid (review, december 2026).
const BELOOFD: Record<string, string[]> = {
  'veiligheid/xss/url:zoek.py': ['<p>Je zocht naar: <b>vet</b></p>'],
  'veiligheid/invoer/inhoud:spaties.py': ["200 {'lengte': 3}"],
  'veiligheid/zichtbaar/uitzetten:dicht.py': ['/docs 404', '/sessies 200'],
  // De limiet op /wijzig staat in de les alleen in woorden.
  'veiligheid/wachtwoorden/pogingen:pogingen.py': ['/wijzig: [200, 200, 200, 200, 200, 429]'],
};

let runner: FastApiRunner;
const data: Record<string, unknown> = {};
const uitvoer: OutputEvent[] = [];

beforeAll(async () => {
  setPyodideLoader(async () => {
    const mod = await import(
      /* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href
    );
    return mod.loadPyodide({ indexURL: PYODIDE_DIR, packageBaseUrl: `${WHEELS}/` });
  });
  runner = createFastApiRunner({
    lees: async (naam) => new Uint8Array(readFileSync(join(WHEELS, naam))),
  });
  await runner.init(() => {});
}, 120_000);

// Elke link uit alle lessen van fullstack, één keer: het inlezen kost op een
// runner van CI meer dan vijf seconden. Elke test las ze eerst zelf, met de
// standaardgrens van vijf seconden, en twee tests vielen zo om op de tijd.
let alleLinks: Link[] = [];
beforeAll(async () => {
  alleLinks = await links();
}, 120_000);

afterAll(() => {
  runner.dispose();
  setPyodideLoader(null);
});

describe('de links Open in de editor van fullstack', () => {
  it('twee links met hetzelfde project hebben dezelfde naam, en twee namen verschillen in inhoud', async () => {
    // Doorloop als leerling: het startbestand van een reeks en het tabblad
    // main.py van dezelfde les gaven "voorbeeld 1" en "voorbeeld 2", twee
    // projecten met dezelfde server.
    const alle = alleLinks;
    const inhoud = (l: Link) => JSON.stringify([l.open, Object.entries(l.files).sort()]);
    const fout: string[] = [];
    const perNaam = new Map<string, string>();
    for (const l of alle) {
      const eerder = perNaam.get(l.naam);
      if (eerder !== undefined && eerder !== inhoud(l))
        fout.push(`${l.les}: ${l.naam} met andere inhoud`);
      perNaam.set(l.naam, inhoud(l));
    }
    const perInhoud = new Map<string, string>();
    for (const l of alle) {
      const sleutel = `${l.les} ${inhoud(l)}`;
      const eerder = perInhoud.get(sleutel);
      if (eerder !== undefined && eerder !== l.naam)
        fout.push(`${l.les}: ${eerder} en ${l.naam} zijn hetzelfde`);
      perInhoud.set(sleutel, l.naam);
    }
    expect(fout).toEqual([]);
  });

  it('Invoer > paden neemt home.html en over.html mee', async () => {
    const alle = alleLinks;
    const paden = alle.filter((l) => l.les.includes('invoer/paden'));
    expect(paden.length).toBeGreaterThan(0);
    for (const l of paden) {
      expect(Object.keys(l.files)).toEqual(
        expect.arrayContaining(['static/pages/home.html', 'static/pages/over.html']),
      );
    }
  });

  it('elk project start, en geen endpoint mist een template of bestand', async () => {
    const alle = alleLinks;
    // Elke hele app in de lessen: wie er een weghaalt of toevoegt, ziet het hier.
    // De bovenkant van main.py in CSS in een eigen bestand is geen app meer.
    expect(alle.filter((l) => l.open === 'main.py').length).toBeGreaterThanOrEqual(69);
    expect(alle.filter((l) => l.open !== 'main.py').length).toBeGreaterThanOrEqual(35);
    // In de volgorde van de route, en elke reeks met een lege map: een script
    // rekent op de database die de lessen ervoor maakten (src/gelukt doet
    // hetzelfde). Op alfabet liet de les over een oude hash een gebruiker
    // achter waar Wachtwoord wijzigen op omviel.
    const volgorde = reeksen(sidebars as never);
    const reeksVan = (les: string) =>
      volgorde.findIndex((r) => r.includes(les.replace(/\.mdx?$/, '')));
    const plek = (les: string) => volgorde.flat().indexOf(les.replace(/\.mdx?$/, ''));
    alle.sort((a, b) => plek(a.les) - plek(b.les));
    const fout: string[] = [];
    let reeks = -2;
    let vorigeLes = '';
    const draai = (files: Record<string, string>, bestand: string) =>
      runner.runFile?.({
        files,
        entry: bestand,
        emit: () => {},
        setData: () => {},
        signal: new AbortController().signal,
      });
    const gooiWeg = (patroon: string) =>
      draai(
        {
          'leeg.py': `import glob, os\nfor f in glob.glob(${JSON.stringify(patroon)}):\n    os.remove(f)\n`,
        },
        'leeg.py',
      );
    for (const link of alle) {
      if (reeksVan(link.les) !== reeks) {
        reeks = reeksVan(link.les);
        await gooiWeg('*.db');
      }
      uitvoer.length = 0;
      await runner.run({
        files: link.files,
        entry: 'main.py',
        emit: (ev) => uitvoer.push(ev),
        setData: (k, v) => {
          data[k] = v;
        },
        signal: new AbortController().signal,
      });
      const stand = data.fastapi as Stand;
      const tekst = uitvoer.map((ev) => ('text' in ev ? ev.text : '')).join('');
      if (!stand?.api) {
        fout.push(`${link.les} (${link.naam}): start niet: ${tekst.slice(0, 300)}`);
        continue;
      }
      // Wat de les eerst laat doen (src/gelukt): een database weggooien, of
      // een script draaien dat de gebruikers registreert. Dat
      // gaat naar de app van die les, dus na de start.
      if (link.les !== vorigeLes) {
        const bron = readFileSync(join(DOCS, link.les), 'utf8');
        for (const [, soort, wat] of bron.matchAll(
          /\{\/\*\s*(weg|draai-ook):\s*([^*]+?)\s*\*\/\}/g,
        )) {
          if (soort === 'weg') await gooiWeg(wat);
          else if (wat in link.files) await draai(link.files, wat);
        }
      }
      vorigeLes = link.les;
      if (link.open !== 'main.py') {
        uitvoer.length = 0;
        await runner.runFile?.({
          files: link.files,
          entry: link.open,
          emit: (ev) => uitvoer.push(ev),
          setData: () => {},
          signal: new AbortController().signal,
        });
        const log = uitvoer.map((ev) => ('text' in ev ? ev.text : '')).join('');
        if (/Error|Connection refused|No such file|geen app|Traceback/.test(log)) {
          fout.push(`${link.les} (${link.open}): ${log.slice(0, 400)}`);
        }
        const belofte = BELOOFD[`${link.les.replace(/\.mdx?$/, '')}:${link.open}`];
        if (belofte && !belofte.every((b) => log.includes(b))) {
          fout.push(
            `${link.les} (${link.open}) belooft ${belofte.join(' / ')}, maar: ${log.slice(0, 400)}`,
          );
        }
        continue;
      }
      for (const e of stand.api.endpoints) {
        if (e.methode !== 'GET' || e.pad.includes('{')) continue;
        uitvoer.length = 0;
        const a = await runner.stuur({ methode: 'GET', pad: e.pad });
        const log = uitvoer.map((ev) => ('text' in ev ? ev.text : '')).join('');
        if (/TemplateNotFound|does not exist|No such file/.test(`${a?.tekst ?? ''}${log}`)) {
          fout.push(`${link.les} (${link.naam}): GET ${e.pad}: ${log.slice(0, 300)}`);
        }
      }
    }
    expect(fout).toEqual([]);
    // Elke belofte hoort bij een link die er is.
    const scripts = new Set(alle.map((l) => `${l.les.replace(/\.mdx?$/, '')}:${l.open}`));
    expect(Object.keys(BELOOFD).filter((k) => !scripts.has(k))).toEqual([]);
  }, 600_000);
});
