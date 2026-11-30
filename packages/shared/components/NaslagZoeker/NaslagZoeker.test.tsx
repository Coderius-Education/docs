// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import NaslagZoeker from './index';

// De zoeker leest de pagina waar hij in staat, en maakt op de cheatsheet van
// de code tussen haakjes een label en van "(nieuw in 3.4)" een markering.
// logica.test.ts test alleen hoe een summary gesplitst wordt; deze test kijkt
// of de summary op de pagina er ook zo uitkomt (review november 2026: met
// `if (!label) continue` bleef "Wat is nieuw? (nieuw in 3.3.2)" ongemerkt).

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function pagina(summaries: string[]): HTMLElement[] {
  const artikel = document.createElement('div');
  artikel.className = 'theme-doc-markdown';
  const kop = document.createElement('h2');
  kop.id = 'vormen';
  kop.textContent = 'Vormen';
  artikel.append(kop);
  const blokken = summaries.map((tekst) => {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = tekst;
    details.append(summary, 'uitleg');
    artikel.append(details);
    return summary;
  });
  const plek = document.createElement('div');
  artikel.prepend(plek);
  document.body.append(artikel);
  render(<NaslagZoeker soort="cheatsheet" />, { container: plek });
  return blokken;
}

describe('NaslagZoeker op de cheatsheet', () => {
  it('maakt van de code tussen haakjes een label, en van "nieuw in" een markering', () => {
    const [metCode, alleenNieuw, gewoon] = pagina([
      'Hoe draai ik een vorm? (angle) (nieuw in 3.4)',
      'Wat is er nieuw in play? (nieuw in 3.3.2)',
      'Hoe maak ik een cirkel?',
    ]);

    expect(metCode.querySelector('code')?.textContent).toBe('angle');
    expect(metCode.querySelector('span')?.textContent).toBe('nieuw in 3.4');
    expect(metCode.firstChild?.textContent).toBe('Hoe draai ik een vorm?');

    expect(alleenNieuw.querySelector('code')).toBeNull();
    expect(alleenNieuw.querySelector('span')?.textContent).toBe('nieuw in 3.3.2');
    expect(alleenNieuw.firstChild?.textContent).toBe('Wat is er nieuw in play?');

    expect(gewoon.childElementCount).toBe(0);
    expect(gewoon.textContent).toBe('Hoe maak ik een cirkel?');
  });
});
