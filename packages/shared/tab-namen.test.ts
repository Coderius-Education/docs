import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// De naam van een tabblad of stap zegt waar de leerling moet klikken
// (schrijfgids §2). In december 2026 telde een doorloop over alle cursussen
// met tabbladen 25 tabbladen die "Stap 1" of "Deel 2" heetten, 90 stappen die
// "De basis" heetten, en zo'n 650 opdrachten die in de rij alleen "Opdracht 2"
// waren. Deze test leest elke les zoals de build (les-schermen.js, met de
// keuzes uit de config van de cursus) en houdt de eerste twee weg.

const require = createRequire(import.meta.url);
const { schermenVan } = require('./plugins/les-schermen.js');
const { mdxParser } = require('./plugins/werkvormen.js');
const { docsMappen } = require('./meet-selectie.js');
const { alleSiteMappen } = require('./sites.js');

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const parse = await mdxParser();

type Scherm = { tab: string; opTab: string; naam: string };
type Opties = { eenScherm?: boolean; stapNaam?: boolean; volScherm?: boolean };
type Les = { naam: string; bron: string; schermen: Scherm[] };
type Cursus = { id: string; opties: Opties; lessen: Les[] };

/** De keuzes van `lesTabs` in de config: `true`, of `{ stapNaam: true, … }`. */
function optiesVan(config: string): Opties | null {
  const waarde = /^\s*lesTabs:\s*(true|\{[^}]*\})/m.exec(config)?.[1];
  if (!waarde) return null;
  const opties: Opties = {};
  for (const sleutel of ['eenScherm', 'stapNaam', 'volScherm'] as const)
    if (new RegExp(`\\b${sleutel}: true\\b`).test(waarde)) opties[sleutel] = true;
  return opties;
}

const bestanden = (map: string): string[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? bestanden(join(map, f.name))
      : /\.mdx?$/.test(f.name)
        ? [join(map, f.name)]
        : [],
  );

const cursussen: Cursus[] = alleSiteMappen()
  .map(({ id, dir }: { id: string; dir: string }) => ({ id, map: join(ROOT, dir) }))
  .filter(({ map }: { map: string }) => existsSync(join(map, 'docusaurus.config.ts')))
  .flatMap(({ id, map }: { id: string; map: string }) => {
    const config = readFileSync(join(map, 'docusaurus.config.ts'), 'utf8');
    const opties = optiesVan(config);
    if (!opties) return [];
    const lessen = docsMappen(config)
      .filter((docs: string) => existsSync(join(map, docs)))
      .flatMap((docs: string) => bestanden(join(map, docs)))
      // Een deel (`_delen/…`) staat in een tabblad van de pagina die het importeert.
      .filter((pad: string) => !/[/\\]_/.test(relative(map, pad)))
      .map((pad: string) => {
        const bron = readFileSync(pad, 'utf8');
        const schermen: Scherm[] = schermenVan(bron, parse, { velden: [], ...opties });
        return { naam: `${id}/${relative(map, pad)}`, bron, schermen };
      });
    return [{ id, opties, lessen }];
  });

describe('de naam van een tabblad of stap zegt wat erin staat', () => {
  it('leest de cursussen met tabbladen', () => {
    // Zonder cursussen zou elke test hieronder groen zijn.
    expect(cursussen.map((c) => c.id)).toEqual(
      expect.arrayContaining(['web', 'python', 'robotica', 'fullstack', 'algorithms', 'godot']),
    );
  });

  it('geen tabblad heet "Stap 1", "Deel 2", "Optie 1" of "Idee 3"', () => {
    // Met `stapNaam` heet `## Stap 2: Stoppen gaat voor` in de rij naar wat na
    // de dubbele punt staat; een tabblad zonder naam krijgt er een in de bron.
    // Zonder `stapNaam` is het label het stuk vóór de dubbele punt: in embedded
    // stond er "Idee 1 | Idee 2 | Idee 3 | Idee 4" en "Optie 1 | Optie 2", en
    // "Reactiespel" en "alleen de simulator" stonden nergens in de rij.
    const fout = cursussen.flatMap((c) =>
      c.lessen.flatMap((les) =>
        [...new Set(les.schermen.map((s) => s.opTab))]
          .filter((op) => /^(Stap|Deel|Optie|Idee) \d+[a-z]?$/.test(op))
          .map((op) => `${les.naam}: ${op}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('geen stap heet De basis', () => {
    // Wat vóór de eerste `###` van een sectie staat, wordt een stap die De
    // basis heet. Begin zo'n sectie, of de uitleg vóór de eerste `##`, met een
    // `###` die zegt waar het over gaat.
    const fout = cursussen.flatMap((c) =>
      c.lessen.flatMap((les) =>
        les.schermen
          .filter((s) => s.naam.endsWith(' › De basis'))
          .map((s) => `${les.naam}: ${s.naam}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('de tekst noemt een staptabblad bij zijn naam, niet bij zijn nummer', () => {
    // `## Stap 2: Van getal naar kleur` heet in de rij "Van getal naar kleur";
    // "zie je in Stap 2" zei dan niet waar je moest klikken.
    const fout = cursussen
      .filter((c) => c.opties.stapNaam)
      .flatMap((c) =>
        c.lessen
          .filter((les) => /^## Stap \d+: /m.test(les.bron))
          .flatMap((les) => {
            let inCode = false;
            return les.bron.split('\n').flatMap((regel) => {
              if (/^\s*```/.test(regel)) inCode = !inCode;
              if (inCode || /^#/.test(regel) || /alt=/.test(regel)) return [];
              return /\b[Ss]tap \d+\b/.test(regel) ? [`${les.naam}: ${regel.slice(0, 80)}`] : [];
            });
          }),
      );
    expect(fout).toEqual([]);
  });
});
