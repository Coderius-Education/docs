// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

// De cheatsheets van python en web staan als losse pagina in src/pages: daar
// is geen .theme-doc-markdown, en staat de zoeker in het <article> van de
// pagina. Web groepeert de rijen onder een hoofdstuk met ###-koppen (Tekst,
// Lijsten onder HTML). Eerst vond de zoeker op zo'n pagina niets, en bleef
// bij het zoeken een ###-kop zonder treffers staan (december 2026).
describe('NaslagZoeker op een losse pagina met ###-groepen', () => {
  function losse(): Record<string, HTMLElement> {
    const artikel = document.createElement('article');
    const plek = document.createElement('div');
    artikel.append(plek);
    const el: Record<string, HTMLElement> = {};
    const voeg = (tag: string, tekst: string, naam: string) => {
      const e = document.createElement(tag);
      if (tag === 'details') {
        const s = document.createElement('summary');
        s.textContent = tekst;
        e.append(s, 'uitleg');
      } else e.textContent = tekst;
      if (tag === 'h2') e.id = naam;
      artikel.append(e);
      el[naam] = e;
    };
    voeg('h2', 'HTML', 'html');
    voeg('h3', 'Tekst', 'tekst');
    voeg('details', 'Hoe maak ik een kop? (h1 t/m h6)', 'kop');
    voeg('details', 'Hoe maak ik een alinea? (p)', 'alinea');
    voeg('h3', 'Lijsten', 'lijsten');
    voeg('details', 'Hoe maak ik een genummerde lijst? (ol)', 'ol');
    document.body.append(artikel);
    render(<NaslagZoeker soort="cheatsheet" />, { container: plek });
    return el;
  }

  it('vindt de blokken in het artikel van de pagina', () => {
    const el = losse();
    expect(screen.getByText('3 onderwerpen. Typ / om te zoeken.')).toBeTruthy();
    expect(el.kop.querySelector('code')?.textContent).toBe('h1 t/m h6');
  });

  it('een / ergens op de pagina gaat naar het zoekveld, in een veld niet', () => {
    // Zo staat het onder het zoekveld.
    losse();
    const veld = screen.getByRole('searchbox');
    const ander = document.body.appendChild(document.createElement('textarea'));
    ander.focus();
    expect(fireEvent.keyDown(ander, { key: '/' })).toBe(true);
    expect(document.activeElement).toBe(ander);
    ander.blur();
    // Zonder preventDefault stond de / daarna in het zoekveld.
    expect(fireEvent.keyDown(document.body, { key: '/' })).toBe(false);
    expect(document.activeElement).toBe(veld);
  });

  it('elke ###-groep heeft zijn eigen ronde hoeken', () => {
    const el = losse();
    expect(el.kop.dataset.rand).toBe('eerste');
    expect(el.alinea.dataset.rand).toBe('laatste');
    expect(el.ol.dataset.rand).toBe('eerste laatste');
  });

  it('een ###-kop zonder treffer gaat weg, en komt terug als het veld leeg is', () => {
    const el = losse();
    const veld = screen.getByRole('searchbox');
    fireEvent.change(veld, { target: { value: 'genummerde' } });
    expect(el.tekst.style.display).toBe('none');
    expect(el.lijsten.style.display).toBe('');
    expect(el.kop.style.display).toBe('none');
    expect(el.ol.dataset.rand).toBe('eerste laatste');
    fireEvent.change(veld, { target: { value: '' } });
    expect(el.tekst.style.display).toBe('');
    expect(el.kop.style.display).toBe('');
  });
});
