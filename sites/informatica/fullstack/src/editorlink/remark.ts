import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { maakProjectHash } from '@coderius/shared/projectlink';
import { type Sidebars, isHeleApp, standenPerLes, titelVan } from './projecten';

// Zet onder elk python-blok dat een hele FastAPI-app is de link "Open in de
// editor": de metastring krijgt `ide=#project=…` (@coderius/shared/projectlink),
// en src/theme/CodeBlock maakt er de link van. Het project is main.py uit het
// blok, met de templates en bestanden zoals ze op dat moment in de route
// staan (projecten.ts). Een blok dat bewust niet draait ({/* niet-compileren:
// … */} erboven), of met `geen-editor-link` in de metastring, krijgt er geen.

interface Knoop {
  type: string;
  lang?: string | null;
  meta?: string | null;
  value?: string;
  children?: Knoop[];
}

export interface Opties {
  docsDir: string;
  sidebars: Sidebars;
}

/** De codeblokken in volgorde, met de knoop ervoor (een marker als niet-compileren). */
function* codeblokken(knoop: Knoop, vorige: Knoop | null = null): Generator<[Knoop, Knoop | null]> {
  if (knoop.type === 'code') yield [knoop, vorige];
  let voor: Knoop | null = null;
  for (const kind of knoop.children ?? []) {
    yield* codeblokken(kind, voor);
    voor = kind;
  }
}

const isNietDraaien = (k: Knoop | null) =>
  k !== null &&
  (k.type === 'mdxFlowExpression' || k.type === 'mdxTextExpression') &&
  /niet-compileren|niet-draaien/.test(k.value ?? '');

export function remarkEditorLinks(opties: Opties) {
  let standen: Map<string, Record<string, string>> | null = null;
  return (tree: Knoop, file: { path?: string; history?: string[] }) => {
    const pad = file.path ?? file.history?.[0];
    if (!pad) return;
    const id = relative(opties.docsDir, pad).replace(/\.mdx?$/, '');
    if (id.startsWith('..')) return;
    standen ??= standenPerLes(opties.docsDir, opties.sidebars);
    const bestanden = standen.get(id) ?? {};
    const apps = [...codeblokken(tree)].filter(
      ([k, vorige]) =>
        k.lang === 'python' &&
        isHeleApp(k.value ?? '') &&
        !isNietDraaien(vorige) &&
        !(k.meta ?? '').includes('geen-editor-link'),
    );
    if (apps.length === 0) return;
    const titel = titelVan(readFileSync(pad, 'utf8')) ?? id;
    apps.forEach(([k], i) => {
      const hash = maakProjectHash({
        naam: apps.length > 1 ? `${titel} (${i + 1})` : titel,
        runnerId: 'fastapi',
        entry: 'main.py',
        files: { ...bestanden, 'main.py': `${(k.value ?? '').replace(/\s+$/, '')}\n` },
      });
      k.meta = `${k.meta ? `${k.meta} ` : ''}ide=${hash}`;
    });
  };
}
