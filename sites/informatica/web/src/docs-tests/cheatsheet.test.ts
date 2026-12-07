import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { splitsLabel } from '../../../../../packages/shared/components/NaslagZoeker/logica';

// De cheatsheet heeft de zoeker van play, fullstack en linux (december 2026).
// Eerst was hij een rij losse blauwe kaarten met een titel als "Koppen — h1 t/m h6",
// een inhoudsopgave met drie hoofdstukken en geen zoekveld. Nu is elk onderwerp
// een compacte rij met een vraag, en staat de code als label ernaast. Dat
// label komt uit de summary ("Hoe maak ik een kop? (h1 t/m h6)"), en dat werkt
// alleen als de code aan het eind tussen haakjes staat, zonder haakjes erin.

const pad = fileURLToPath(new URL('../pages/cheatsheet.mdx', import.meta.url));
const tekst = readFileSync(pad, 'utf8');
const summaries = [...tekst.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].trim());

describe('de cheatsheet van web', () => {
  it('heeft de gedeelde zoeker, en geen inhoudsopgave rechts', () => {
    expect(tekst).toMatch(/<NaslagZoeker soort="cheatsheet"/);
    expect(tekst).toMatch(/^hide_table_of_contents: true$/m);
  });

  it('elk onderwerp is een uitklapblok onder een hoofdstuk', () => {
    expect(summaries.length).toBeGreaterThan(40);
    // Een losse codeblok buiten een blok vindt de zoeker niet.
    const buiten = tekst.replace(/<details>[\s\S]*?<\/details>/g, '');
    expect(buiten).not.toMatch(/```/);
  });

  it('elke vraag eindigt op de code tussen haakjes', () => {
    const fout = summaries.filter((s) => {
      const { vraag, label } = splitsLabel(s);
      return label === null || !/\?$/.test(vraag);
    });
    expect(fout).toEqual([]);
  });

  it('een label overleeft markdown en MDX', () => {
    // MDX maakte van __init__ vetgedrukt "init", en dan had de summary een
    // kind en geen label meer. Een < of { is in MDX een tag of een expressie.
    const fout = summaries.filter((s) => /(^|[^\\])__|<(?!\/)|\{/.test(s.replace(/&lt;/g, '')));
    expect(fout).toEqual([]);
  });
});
