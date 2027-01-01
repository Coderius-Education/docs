import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alleLesbestanden } from '@coderius/shared/voorkennis';
import { describe, expect, it } from 'vitest';
import { knowledgeGraph } from './knowledgeGraph';

// Bewaakt de handgeschreven data achter de skill-tree op /leerlijnen. Ze wijst
// met losse strings naar zichzelf en naar de lessen ('basis', 't06'): een
// typefout in een concept-id tekent een lijn nergens naartoe. De koppeling met
// de lessen loopt via het nummer van de bestandsnaam (04a-f-strings.mdx en t04).

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));

const concepten = knowledgeGraph.concepts;
const tutorials = knowledgeGraph.tutorials;
const conceptIds = new Set(concepten.map((c) => c.id));

// Prefix van een lesbestand: '04a-f-strings.mdx' -> '04a'.
const lesPrefixen = alleLesbestanden(DOCS)
  .map((pad) => basename(pad).match(/^(\d+[a-z]?)-/)?.[1])
  .filter((p): p is string => p !== undefined)
  .sort();

describe('knowledgeGraph.js', () => {
  it('concept-ids en tutorial-ids zijn uniek', () => {
    expect(conceptIds.size).toBe(concepten.length);
    const tIds = tutorials.map((t) => t.id);
    expect(new Set(tIds).size).toBe(tIds.length);
  });

  it('elke tutorial-id past bij het nummer in zijn titel, in oplopende volgorde', () => {
    const kapot = tutorials
      .filter((t) => `t${t.title.match(/^(\d+)\. /)?.[1]}` !== t.id)
      .map((t) => `${t.id}: '${t.title}'`);
    expect(kapot).toEqual([]);

    const nummers = tutorials.map((t) => Number(t.id.slice(1)));
    expect(nummers).toEqual([...nummers].sort((a, b) => a - b));
  });

  it('elke impact wijst naar een bestaand concept, hoogstens één keer per tutorial', () => {
    const kapot: string[] = [];
    for (const t of tutorials) {
      const gezien = new Set<string>();
      for (const imp of t.impact) {
        if (!conceptIds.has(imp.concept))
          kapot.push(`${t.id} -> onbekend concept '${imp.concept}'`);
        if (gezien.has(imp.concept)) kapot.push(`${t.id} -> '${imp.concept}' dubbel`);
        gezien.add(imp.concept);
      }
    }
    expect(kapot).toEqual([]);
  });

  it('elk impact-niveau ligt tussen 1 en maxLevel van het concept', () => {
    // SkillTree tekent maxLevel + 1 bolletjes en zoekt daarin het niveau op;
    // een niveau daarbuiten krijgt nooit een tekstballon.
    const maxPerConcept = new Map(concepten.map((c) => [c.id, c.maxLevel]));
    const kapot: string[] = [];
    for (const t of tutorials) {
      for (const imp of t.impact) {
        const max = maxPerConcept.get(imp.concept) ?? 0;
        if (!Number.isInteger(imp.level) || imp.level < 1 || imp.level > max) {
          kapot.push(`${t.id}/${imp.concept}: niveau ${imp.level} (max ${max})`);
        }
      }
    }
    expect(kapot).toEqual([]);
  });

  it('niveaus lopen per concept niet terug over de tutorials heen', () => {
    // De componenten nemen het maximum tot nu toe; een lager niveau in een
    // latere tutorial is dus een typefout die nooit zichtbaar wordt.
    const hoogste = new Map<string, { level: number; tutorial: string }>();
    const kapot: string[] = [];
    for (const t of tutorials) {
      for (const imp of t.impact) {
        const vorig = hoogste.get(imp.concept);
        if (vorig && imp.level <= vorig.level) {
          kapot.push(`${t.id}/${imp.concept}: ${imp.level} na ${vorig.level} in ${vorig.tutorial}`);
        }
        hoogste.set(imp.concept, { level: imp.level, tutorial: t.id });
      }
    }
    expect(kapot).toEqual([]);
  });

  it('elk concept wordt door minstens één tutorial geraakt', () => {
    const geraakt = new Set(tutorials.flatMap((t) => t.impact.map((i) => i.concept)));
    expect([...conceptIds].filter((id) => !geraakt.has(id))).toEqual([]);
  });

  it('elke tutorial hoort bij minstens één les in docs/', () => {
    const nummers = new Set(lesPrefixen.map((p) => p.replace(/[a-z]$/, '')));
    const kapot = tutorials.filter((t) => !nummers.has(t.id.slice(1))).map((t) => t.id);
    expect(kapot).toEqual([]);
  });
});
