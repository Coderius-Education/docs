import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setPyodideLoader } from '@coderius/python-runner/PyodideProvider';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { leesProjectHash } from '@coderius/shared/projectlink';
import { siteDir } from '@coderius/shared/sites';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sidebars from '../../../../../sites/informatica/fullstack/sidebars';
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
      uit.push({ les: pad.slice(DOCS.length + 1), naam: project.naam, files: project.files });
    }
  }
  return uit;
}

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

afterAll(() => {
  runner.dispose();
  setPyodideLoader(null);
});

describe('de links Open in de editor van fullstack', () => {
  it('elk project start, en geen endpoint mist een template of bestand', async () => {
    const alle = await links();
    // Elke hele app in de lessen: wie er een weghaalt of toevoegt, ziet het hier.
    expect(alle.length).toBeGreaterThanOrEqual(70);
    const fout: string[] = [];
    for (const link of alle) {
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
  }, 600_000);
});
