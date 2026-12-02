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
  });

  it('zegt bij HTML uit een string wat er in de @app-regel bij moet', () => {
    render(<Antwoorden tot="html" />);
    expect(rijen()[1].textContent).toContain('response_class=HTMLResponse');
  });

  it('in een les geen kolom met links: de les is waar je bent', () => {
    render(<Antwoorden tot="template" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('columnheader').map((k) => k.textContent)).toEqual([
      'Je schrijft',
      'De browser krijgt',
      'Kies dit voor',
    ]);
  });

  it('zonder grens: alle soorten, elk met een link naar zijn les, en geen rij nieuw', () => {
    render(<Antwoorden />);
    expect(rijen()).toHaveLength(SOORTEN.length);
    expect(screen.queryByText('nieuw')).toBeNull();
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(SOORTEN.map((s) => `/docs/${s.les}`));
    expect(links.map((l) => l.textContent)).toEqual(SOORTEN.map((s) => s.titel));
  });

  it('een onbekende naam stopt de build in plaats van een lege of hele tabel te tonen', () => {
    const stil = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Antwoorden tot="templaat" />)).toThrow(/onbekende soort/);
    stil.mockRestore();
  });
});
