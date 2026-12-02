// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Antwoorden from './index';
import { SOORTEN } from './soorten';

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

afterEach(cleanup);

const KOLOMMEN = ['Je schrijft', 'De browser krijgt', 'Kies dit voor'];
const rijen = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row');

describe('<Antwoorden>', () => {
  it('toont de soorten tot en met de les, en zegt in woorden welke nieuw is', () => {
    render(<Antwoorden tot="bestand" />);
    expect(rijen()).toHaveLength(3);
    expect(rijen()[2].textContent).toContain('FileResponse');
    // Een kleur alleen is er op papier en voor een schermlezer niet.
    expect(within(rijen()[2]).getByText('nieuw')).toBeTruthy();
    expect(within(rijen()[0]).queryByText('nieuw')).toBeNull();
    expect(within(rijen()[1]).queryByText('nieuw')).toBeNull();
    // De balk hangt aan de klasse van de rij: alleen de nieuwe heeft er een.
    expect(rijen().map((r) => r.className !== '')).toEqual([false, false, true]);
  });

  // Een tabel van één rij heeft niets om nieuw naast te zijn.
  it('met één soort is geen rij nieuw', () => {
    render(<Antwoorden tot="json" />);
    expect(rijen()).toHaveLength(1);
    expect(screen.queryByText('nieuw')).toBeNull();
    expect(rijen()[0].className).toBe('');
  });

  // Op een telefoon staat de kop van de kolom vóór de cel (zie de opmaak).
  it('elke cel na de code kent de kop van zijn kolom', () => {
    render(<Antwoorden tot="bestand" />);
    for (const rij of rijen()) {
      const cellen = within(rij).getAllByRole('cell');
      expect(cellen.map((c) => c.getAttribute('data-kop'))).toEqual([
        null,
        'De browser krijgt',
        'Kies dit voor',
      ]);
    }
  });

  it('de tabel heeft een naam voor een schermlezer', () => {
    render(<Antwoorden tot="html" />);
    expect(screen.getByRole('table', { name: /Soorten antwoord/ })).toBeTruthy();
  });

  it('zegt bij HTML uit een string wat er in de @app-regel bij moet', () => {
    render(<Antwoorden tot="html" />);
    expect(rijen()[1].textContent).toContain('response_class=HTMLResponse');
  });

  it('in een les geen links: de les is waar je bent', () => {
    render(<Antwoorden tot="template" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('columnheader').map((k) => k.textContent)).toEqual(KOLOMMEN);
  });

  it('zonder grens: alle soorten, elk met een link naar zijn les, en geen rij nieuw', () => {
    render(<Antwoorden />);
    expect(rijen()).toHaveLength(SOORTEN.length);
    expect(screen.queryByText('nieuw')).toBeNull();
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(SOORTEN.map((s) => `/docs/${s.les}`));
    expect(links.map((l) => l.textContent)).toEqual(SOORTEN.map((s) => s.titel));
    // De link staat onder de code, in de rij van zijn soort. Een vierde kolom
    // liet 130 pixels per kolom over: elke rij was vier of vijf regels hoog.
    expect(screen.getAllByRole('columnheader').map((k) => k.textContent)).toEqual(KOLOMMEN);
    for (const [plek, rij] of rijen().entries()) {
      const eerste = within(rij).getAllByRole('cell')[0];
      expect(within(eerste).getByRole('link').textContent).toBe(SOORTEN[plek].titel);
      expect(eerste.textContent).toContain('Uitleg: ');
    }
  });

  it('een onbekende naam stopt de build in plaats van een lege of hele tabel te tonen', () => {
    const stil = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Antwoorden tot="templaat" />)).toThrow(/onbekende soort/);
    stil.mockRestore();
  });
});
