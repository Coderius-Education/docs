import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { splitsLabel } from '../../../../../packages/shared/components/NaslagZoeker/logica';

// De cheatsheet heeft de zoeker van fullstack en linux (november 2026). Eerst
// had play een eigen zoekveld dat alleen in de vragen zocht, een rooster van
// kaarten waarin een blok dat je opende naar een andere plek sprong, en
// bovenaan acht blokken over versies van play: wie een cirkel zocht, zag die
// pas twee schermen lager. De vraag en de code ernaast komen uit de summary
// ("Hoe verwijder ik een vorm? (remove)"), en dat werkt alleen als de code
// aan het eind tussen haakjes staat.

const pad = fileURLToPath(new URL('../../docs/cheatsheet.md', import.meta.url));
const tekst = readFileSync(pad, 'utf8');
const summaries = [...tekst.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].trim());
const koppen = [...tekst.matchAll(/^## (.+)$/gm)].map((m) => m[1]);

describe('de cheatsheet van play', () => {
  it('heeft de gedeelde zoeker, en geen eigen rooster meer', () => {
    expect(tekst).toMatch(/<NaslagZoeker soort="cheatsheet"/);
    expect(tekst).not.toMatch(/CheatsheetGrid|CheatsheetSearch/);
    // De onderwerpen staan niet in de volgorde van de hoofdstukken (Global
    // na Tijd, Levels vóór Video): de inleiding belooft dat dus niet.
    expect(tekst).not.toMatch(/volgorde van de hoofdstukken/);
  });

  it('heeft geen inhoudsopgave rechts: de zoeker heeft een knop per hoofdstuk', () => {
    // Op verzoek van de opdrachtgever (november 2026): de rij knoppen van de
    // zoeker en de inhoudsopgave noemden dezelfde achttien hoofdstukken.
    expect(tekst).toMatch(/^hide_table_of_contents: true$/m);
  });

  it('begint met de lesstof; de versies van play staan onderaan, met het oude anker', () => {
    // De navbar linkt "Nieuw: v3.5" naar #play-package.
    expect(koppen[0]).toBe('Editor');
    expect(koppen.at(-1)).toBe('Versies van play \\{#play-package}');
  });

  it('elke vraag met code eindigt op die code tussen haakjes', () => {
    // "Hoe maak ik een vorm onzichtbaar (hide)?" gaf geen label, en
    // "(nieuw in 3.4)" werd eerst zelf het label.
    const fout = summaries.filter((s) => {
      const { vraag, label } = splitsLabel(s);
      return (
        /\)\?$/.test(s) ||
        /\([^)]*\)\s*\?/.test(vraag) ||
        (label !== null && /nieuw in/.test(label)) ||
        /\s{2}/.test(s)
      );
    });
    expect(fout).toEqual([]);
  });

  it('stable betekent dat de vorm niet draait, niet dat hij niet beweegt', () => {
    // Doorloop als leerling (november 2026): play geeft een vorm met
    // stable=True een oneindig traagheidsmoment. Een blok met stable=True en
    // zwaartekracht werd 345 pixels weggeduwd door een bal.
    expect(tekst).not.toMatch(/zal deze niet bewegen/);
    expect(tekst).toMatch(/\| stable \| True: de vorm draait niet/);
  });

  it('een markering "nieuw in" is een versie van play', () => {
    const nieuw = summaries.map((s) => splitsLabel(s).nieuw).filter(Boolean);
    expect(nieuw.length).toBeGreaterThan(10);
    expect(nieuw.filter((v) => !/^3\.\d+(\.\d+)?$/.test(v as string))).toEqual([]);
  });
});
