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

/**
 * De bestanden, en wat de editor zelf ophaalt: een pagina die htmx laadt uit
 * static/js/ (de lessen laten de leerling het bestand daar neerzetten) krijgt
 * htmx.min.js erbij. Zonder deed in de XSS-reeks elk formulier een gewone GET.
 */
export function metBibliotheken(files: Record<string, string>): {
  files: Record<string, string>;
  haal?: Record<string, string>;
} {
  const htmx = 'static/js/htmx.min.js';
  const nodig = Object.entries(files).some(
    ([pad, inhoud]) => pad.endsWith('.html') && inhoud.includes(`src="/${htmx}"`),
  );
  return nodig && !(htmx in files) ? { files, haal: { [htmx]: 'htmx' } } : { files };
}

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
    // Twee blokken met dezelfde app (het startbestand van een reeks, en
    // hetzelfde bestand als tabblad main.py) zijn één project: met een eigen
    // nummer maakte de editor er twee, "voorbeeld 1" en "voorbeeld 2".
    const verschillend = [...new Set(apps.map(([k]) => code(k)))];
    for (const [k] of apps) {
      const i = verschillend.indexOf(code(k));
      zet(
        k,
        maakProjectHash({
          // Geen "(2)": zo nummert de editor een tweede project uit dezelfde link.
          naam: verschillend.length > 1 ? `${titel}, voorbeeld ${i + 1}` : titel,
          runnerId: 'fastapi',
          entry: 'main.py',
          ...metBibliotheken({ ...bestanden, 'main.py': code(k) }),
        }),
      );
    }
    for (const [k, script] of metScript) {
      zet(
        k,
        maakProjectHash({
          naam: `${titel}: ${script.pad}`.slice(0, 120),
          runnerId: 'fastapi',
          entry: 'main.py',
          ...metBibliotheken({ ...script.files, [script.pad]: code(k) }),
          open: script.pad,
        }),
      );
    }
  };
}
