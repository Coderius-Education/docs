import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alleSiteMappen } from './sites';

// Docusaurus haalt de titel van een pagina uit de eerste kop, maar alleen als
// daar niets dan imports boven staat. Met een commentaar erboven (een
// stijl-uitzondering) heette een hand-out in het tabblad van de browser, in de
// lijst met lessen en bij Volgende "04-minimax-op-papier".

const ROOT = join(__dirname, '../..');
const KOP = /^---\n[\s\S]*?\n---\n/;

/** Staat er commentaar boven de titel, in een pagina zonder `title`? */
function commentaarBovenTitel(tekst: string): boolean {
  const kop = KOP.exec(tekst)?.[0] ?? '';
  if (/^title:/m.test(kop)) return false;
  return /^(?:\s|import [^\n]*\n)*\{\/\*[\s\S]*?\*\/\}\s*(?:import [^\n]*\n|\s|\{\/\*[\s\S]*?\*\/\})*# /.test(
    tekst.slice(kop.length),
  );
}

const paginas = alleSiteMappen().flatMap(({ dir }) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !['node_modules', 'build', 'static'].includes(e.name))
    .filter((e) => !e.name.startsWith('.'))
    .flatMap((e) =>
      readdirSync(join(ROOT, dir, e.name), { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.mdx?$/.test(f))
        .map((f) => join(dir, e.name, f)),
    ),
);

describe('de titel van een pagina', () => {
  it('herkent commentaar boven de kop', () => {
    expect(commentaarBovenTitel('---\na: 1\n---\n\n{/* x */}\n\n# Titel\n')).toBe(true);
    expect(commentaarBovenTitel('---\na: 1\n---\n\n# Titel\n\n{/* x */}\n')).toBe(false);
    expect(commentaarBovenTitel('---\ntitle: Titel\n---\n\n{/* x */}\n\n# Titel\n')).toBe(false);
  });

  it('heeft nergens commentaar erboven', () => {
    expect(paginas.length).toBeGreaterThan(500);
    expect(
      paginas.filter((p) => commentaarBovenTitel(readFileSync(join(ROOT, p), 'utf8'))),
    ).toEqual([]);
  });
});
