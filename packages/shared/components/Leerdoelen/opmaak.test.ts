import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Alle onderdelen van de leerdoelen delen één styles.module.css. De blokken
// van een niveau met projecten kregen eerst de klasse `groep`, en die bestond
// al: de groepen op de vergelijkpagina (Verschillen) van vijf andere cursussen
// kregen er een kader, een afgeronde hoek en een marge door. Geen test zag
// het. De klassen van het ene onderdeel horen dus niet ook van een ander te
// zijn.

const MAP = fileURLToPath(new URL('.', import.meta.url));
const klassenIn = (bestand: string) =>
  new Set([...readFileSync(MAP + bestand, 'utf8').matchAll(/styles\.(\w+)/g)].map((m) => m[1]));

describe('de opmaak van de leerdoelen', () => {
  // Wat alleen bij een niveau met projecten hoort.
  const VAN_PROJECTEN = [
    'blok',
    'blokKop',
    'blokKeuze',
    'projecten',
    'project',
    'projectKop',
    'projectNaam',
    'gedeeld',
    'gedeeldDeel',
    'inProject',
    'gebruikt',
    'gebruiktKop',
    'start',
    'uitleg',
  ];

  it('de klassen van de projectblokken staan in geen ander onderdeel', () => {
    const anderen = readdirSync(MAP).filter(
      (f) =>
        f.endsWith('.tsx') && !f.includes('.test.') && !/^(Niveau|ProjectenUitleg)\.tsx$/.test(f),
    );
    expect(anderen.length).toBeGreaterThan(4);
    for (const bestand of anderen) {
      const gedeeld = VAN_PROJECTEN.filter((k) => klassenIn(bestand).has(k));
      expect(gedeeld, bestand).toEqual([]);
    }
  });

  it('Niveau en ProjectenUitleg gebruiken die klassen, en ze bestaan in de opmaak', () => {
    const css = readFileSync(`${MAP}styles.module.css`, 'utf8');
    const gebruikt = new Set([...klassenIn('Niveau.tsx'), ...klassenIn('ProjectenUitleg.tsx')]);
    for (const k of VAN_PROJECTEN) {
      expect(gebruikt.has(k), `${k} wordt nergens gebruikt`).toBe(true);
      expect(css, `${k} staat niet in de opmaak`).toMatch(new RegExp(`\\.${k}\\b`));
    }
    // `groep` is van de vergelijkpagina: daar alleen de dt en de dd.
    expect(gebruikt.has('groep')).toBe(false);
    expect(css).not.toMatch(/^\.groep \{/m);
  });

  it('op papier blijft de balk van een blok bij zijn kaarten, en is een label omrand', () => {
    const css = readFileSync(`${MAP}styles.module.css`, 'utf8');
    const regel = (selector: string) =>
      css.match(new RegExp(`^${selector.replace(/[.]/g, '\\.')} \\{[^}]*\\}`, 'm'))?.[0] ?? '';
    expect(regel('.blokKop')).toContain('break-after: avoid');
    expect(regel('.blokKop')).toContain('break-inside: avoid');
    expect(regel('.project')).toContain('break-inside: avoid');
    expect(regel('.gebruikt li')).toContain('border:');
    // In een raster liet de balk toch los (in Chromium gemeten in de PDF: de
    // balk van Keuze op pagina 2, zijn kaarten op 3). Op papier staan de
    // kaarten daarom in kolommen.
    const print = css.slice(css.lastIndexOf('@media print'));
    expect(print).toMatch(/\.projecten \{[^}]*display: block;[^}]*columns: 2;/);
    expect(print).toMatch(/\.blok \{[^}]*overflow: visible;/);
  });
});
