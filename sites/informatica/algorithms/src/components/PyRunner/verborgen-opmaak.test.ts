import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// De code die al klaarstaat stond eerst in een uitklapblok onder de editor.
// In een les-tabblad kreeg dat blok de opmaak van een tip (77 pixels), en ook
// zonder die opmaak kostte de regel 34 pixels: zestien schermen Aan de slag
// van de route machine learning waren daardoor op 1280×720 te lang. Nu is
// het een knop in de werkbalk, op de plek van het label Python. Of het in de
// browser past, meet scripts/meet-les-tabs.mjs.

const bron = readFileSync(new URL('./PyRunnerImpl.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./styles.module.css', import.meta.url), 'utf8');

describe('de code die al klaarstaat', () => {
  it('is geen uitklapblok onder de editor', () => {
    expect(bron).not.toMatch(/<details[\s\S]{0,80}verborgen/);
    expect(bron).not.toContain('<summary>');
  });

  it('opent met een knop in de werkbalk, die zegt of hij open is', () => {
    const balk = bron.slice(
      bron.indexOf('className={styles.toolbar}'),
      bron.indexOf('className={styles.codeVak}'),
    );
    expect(balk).toContain('Klaargezette code');
    expect(balk).toContain('aria-expanded={toonKlaar}');
    expect(balk).toContain('aria-controls={klaarId}');
  });

  it('een smalle werkbalk breekt de knoppen af in plaats van ze te verbergen', () => {
    // Eerst kort het label in (zie de werkbalk hieronder); is er dan nog te
    // weinig ruimte (een telefoon), dan breken de knoppen af in hun eigen rij.
    const regel = css.match(/\n\.actions \{([^}]*)\}/)?.[1] ?? '';
    expect(regel).toMatch(/flex-wrap: wrap;/);
    expect(regel).not.toContain('overflow');
  });
});

describe('de lettergrootte van A− en A+', () => {
  it('telt ook in een tabblad, waar de code zelf kleiner kan worden', () => {
    // De editor zet --editor-schaal (HighlightedEditor); deze regel met
    // !important ging eroverheen, en dan deed A+ in een tabblad niets.
    expect(css).toContain('var(--code-schaal, 1) * var(--editor-schaal, 1)');
    expect(bron).toContain('<EditorHulp');
  });
});

describe('de werkbalk boven de code', () => {
  const regel = (klasse: string) => css.split(`\n${klasse} {`)[1]?.split('}')[0] ?? '';
  it('blijft één regel als de codekolom smaller wordt', () => {
    // Met flex-wrap op de hele balk ging het label met de tip of het antwoord
    // open naar een tweede regel; in tien metingen paste het scherm niet meer.
    expect(regel('.toolbar')).toContain('flex-wrap: nowrap');
    expect(css).toMatch(/\.label,\n\.klaarKnop \{[^}]*min-width: 0[^}]*text-overflow: ellipsis/);
    // De knoppen krimpen niet: krimpend brak de laatste al af bij een halve
    // pixel te weinig.
    expect(regel('.actions')).toContain('flex: none');
    expect(regel('.actions')).toContain('max-width: 100%');
    expect(regel('.actions')).toContain('flex-wrap: wrap');
  });
  it('de knop Aa staat er niet zolang een tip of antwoord open staat', () => {
    // De codekolom is dan 279 tot 314 pixels; met Aa erbij pasten de knoppen
    // niet meer, en waren zeven metingen 17 tot 20 pixels te lang.
    expect(bron).toContain('editable && !hulpOpen && (');
  });
});
