import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { maakProjectHash } from '@coderius/shared/projectlink';
import { type LesProject, type Sidebars, isHeleApp, projectenPerLes, titelVan } from './projecten';

// Zet onder elk python-blok dat een hele FastAPI-app is de link "Open in de
// editor": de metastring krijgt `ide=#project=…` (@coderius/shared/projectlink),
// en src/theme/CodeBlock maakt er de link van. Het project is main.py uit het
// blok, met de templates en bestanden zoals ze op dat moment in de route
// staan (projecten.ts). Een script uit Veiligheid (bezoeker.py, teller.py)
// krijgt ook een link: het project met main.py zoals de les hem op dat moment
// laat staan, en het script open, zodat de knop Draai bezoeker.py er staat.
// Een blok dat bewust niet draait ({/* niet-compileren: … */} erboven), of met
// `geen-editor-link` in de metastring, krijgt er geen.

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
  let projecten: Map<string, LesProject> | null = null;
  return (tree: Knoop, file: { path?: string; history?: string[] }) => {
    const pad = file.path ?? file.history?.[0];
    if (!pad) return;
    const id = relative(opties.docsDir, pad).replace(/\.mdx?$/, '');
    if (id.startsWith('..')) return;
    projecten ??= projectenPerLes(opties.docsDir, opties.sidebars);
    const les = projecten.get(id);
    const { 'main.py': _, ...bestanden } = les?.na ?? {};
    const blokken = [...codeblokken(tree)].filter(
      ([k, vorige]) =>
        k.lang === 'python' &&
        !isNietDraaien(vorige) &&
        !(k.meta ?? '').includes('geen-editor-link'),
    );
    const apps = blokken.filter(([k]) => isHeleApp(k.value ?? ''));
    const code = (k: Knoop) => `${(k.value ?? '').replace(/\s+$/, '')}\n`;
    const scripts = [...(les?.scripts ?? [])];
    const metScript = blokken.flatMap(([k]) => {
      if (isHeleApp(k.value ?? '')) return [];
      const i = scripts.findIndex(
        (s) => s.code.replace(/\s+$/, '') === (k.value ?? '').replace(/\s+$/, ''),
      );
      return i < 0 ? [] : [[k, scripts.splice(i, 1)[0]] as const];
    });
    if (apps.length === 0 && metScript.length === 0) return;
    const titel = titelVan(readFileSync(pad, 'utf8')) ?? id;
    const zet = (k: Knoop, hash: string) => {
      k.meta = `${k.meta ? `${k.meta} ` : ''}ide=${hash}`;
    };
    apps.forEach(([k], i) => {
      zet(
        k,
        maakProjectHash({
          naam: apps.length > 1 ? `${titel} (${i + 1})` : titel,
          runnerId: 'fastapi',
          entry: 'main.py',
          files: { ...bestanden, 'main.py': code(k) },
        }),
      );
    });
    for (const [k, script] of metScript) {
      zet(
        k,
        maakProjectHash({
          naam: `${titel}: ${script.pad}`.slice(0, 120),
          runnerId: 'fastapi',
          entry: 'main.py',
          files: { ...script.files, [script.pad]: code(k) },
          open: script.pad,
        }),
      );
    }
  };
}
