import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// De root-CLAUDE.md laadt bij elke sessie. Hij groeide naar
// 38.000 woorden, omdat elke wijziging haar verhaal erin zette, en tussen al
// die metingen vielen de regels niet meer op. Nu staan daar de regels, en in
// org-handbook/achtergrond/ waarom ze er zijn.

const ROOT = join(__dirname, '..', '..');
const MAP = 'org-handbook/achtergrond';
const MAX_WOORDEN = 6000;

const lees = (pad: string) => readFileSync(join(ROOT, pad), 'utf8');
const gids = lees('CLAUDE.md');
const achtergrond = readdirSync(join(ROOT, MAP)).sort();

/** De koppen en de vetgedrukte openingen van alinea's: daar verwijzen andere bestanden naar. */
const titels = [gids, ...achtergrond.map((f) => lees(`${MAP}/${f}`))].flatMap((tekst) =>
  [...tekst.matchAll(/^#{1,4} (.+)$|^(?:- )?\*\*([^*]+)\*\*/gm)].map((m) =>
    (m[1] ?? m[2]).replace(/\s+/g, ' '),
  ),
);

const OVERSLAAN = new Set(['node_modules', 'build', 'static', 'docs', '.docusaurus', '.git']);
function bestanden(map: string): string[] {
  return readdirSync(join(ROOT, map), { withFileTypes: true }).flatMap((e) => {
    const pad = map ? `${map}/${e.name}` : e.name;
    if (OVERSLAAN.has(e.name)) return [];
    if (e.isDirectory()) return bestanden(pad);
    return /\.(?:md|tsx?|jsx?|mjs|yml|py|css)$/.test(e.name) ? [pad] : [];
  });
}

/** De naam in "zie de root-CLAUDE.md, X" en in "zie X in de root-CLAUDE.md". */
function verwijzingen(tekst: string): string[] {
  const plat = tekst.replace(/\n\s*(?:\/\/|\*|#)?\s*/g, ' ');
  return [
    ...plat.matchAll(/root-`?CLAUDE\.md`?, "?([A-Z][^;:,)."]+)/g),
    ...plat.matchAll(/\bzie "?([A-Z][^;:,)."]+)"? in de root-`?CLAUDE\.md/g),
  ].map((m) => m[1].replace(/ en$| en $/, '').trim());
}

const bestaat = (naam: string) =>
  titels.some((t) => t.startsWith(naam)) ||
  // "Les-tabbladen en Wat linux erbij bracht" zijn er twee.
  (naam.includes(' en ') &&
    naam.split(' en ').every((deel) => titels.some((t) => t.startsWith(deel.replace(/"/g, '')))));

describe('de gids in de root', () => {
  it('blijft kort: het verhaal achter een regel hoort in het achtergrondbestand', () => {
    expect(gids.split(/\s+/).length).toBeLessThan(MAX_WOORDEN);
  });

  it('noemt elk achtergrondbestand in de tabel, en geen dat niet bestaat', () => {
    const genoemd = [...gids.matchAll(/^\|.*\| `([\w-]+\.md)` \|$/gm)].map((m) => m[1]);
    expect(genoemd.sort()).toEqual(achtergrond);
  });

  it('laadt de achtergrond niet vanzelf mee', () => {
    expect(gids).not.toMatch(/^@org-handbook\/achtergrond/m);
  });

  it('leest een verwijzing in beide vormen', () => {
    expect(verwijzingen('(zie de root-`CLAUDE.md`, Les-tabbladen, voor de stappen)')).toEqual([
      'Les-tabbladen',
    ]);
    expect(verwijzingen('zie "Pyodide" in\n  de root-`CLAUDE.md`), en zie Begrippen.')).toEqual([
      'Pyodide',
    ]);
  });

  it('elke verwijzing naar de gids komt ergens uit', () => {
    const alle = ['packages', 'scripts', 'sites', '.github', '.claude', 'org-handbook']
      .flatMap(bestanden)
      .filter((pad) => !pad.endsWith('claude-gids.test.ts'));
    let aantal = 0;
    const kwijt: string[] = [];
    for (const pad of alle)
      for (const naam of verwijzingen(lees(pad))) {
        aantal++;
        if (!bestaat(naam)) kwijt.push(`${pad}: ${naam}`);
      }
    expect(aantal).toBeGreaterThan(40);
    expect(kwijt).toEqual([]);
  });
});
