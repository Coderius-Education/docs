// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { leesLeerdoelen } from '../../leerdoelen';
import ProjectenUitleg from './ProjectenUitleg';

// Op een niveau met projecten staan bij elk concept de lessen waar je het
// leert. Zonder uitleg las dat als de lijst van wat je moest inleveren: de
// opdrachtgever vroeg om duidelijk te maken dat het om de concepten van het
// project gaat, en dat de lessen (bij Algoritmiek fase A tot en met F) hulp
// zijn.

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(cleanup);

const basis = {
  niveaus: ['1'],
  onderwerpen: [
    { id: 'py', label: 'Python' },
    { id: 'shop', label: 'Shopping' },
  ],
  concepten: [
    { id: 'lijst', onderwerp: 'py', concept: 'een lijst', 1: 'basis' },
    { id: 'csv', onderwerp: 'shop', concept: 'een CSV inlezen', 1: 'basis' },
  ],
};
const met = (projecten: object) =>
  leesLeerdoelen({
    ...basis,
    concepten: basis.concepten.map((c) =>
      c.onderwerp === 'py' ? { ...c, gebruiktIn: ['shop'] } : c,
    ),
    projecten: { niveau: '1', basis: ['shop'], ...projecten },
  });

describe('ProjectenUitleg', () => {
  it('zegt waar je op beoordeeld wordt, en dat de lessen hulp zijn die niet meetelt', () => {
    render(<ProjectenUitleg leerdoelen={met({ hulp: 'de lessen van fase A tot en met F' })} />);
    const termen = screen.getAllByRole('term').map((t) => t.textContent);
    expect(termen).toEqual(['Waar je op beoordeeld wordt', 'Wat je daarbij helpt']);
    const [beoordeeld, hulp] = screen.getAllByRole('definition').map((d) => d.textContent);
    expect(beoordeeld).toMatch(/^De concepten van de projecten die je maakt\./);
    expect(hulp).toMatch(/^De lessen van fase A tot en met F\. /);
    expect(hulp).toMatch(/tellen zelf niet mee/);
  });

  it('wijst op het overzicht naar de pagina van het niveau, en op die pagina naar beneden', () => {
    const l = met({});
    const { unmount } = render(<ProjectenUitleg leerdoelen={l} />);
    expect(screen.getByRole('link', { name: 'Niveau 1' }).getAttribute('href')).toBe(
      '/leerdoelen/niveau-1',
    );
    unmount();
    render(<ProjectenUitleg leerdoelen={l} opPagina />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/Ze staan hieronder, per project\./)).toBeTruthy();
  });

  it('noemt zonder hulp in het bestand de lessen bij elk concept', () => {
    render(<ProjectenUitleg leerdoelen={met({})} opPagina />);
    expect(screen.getAllByRole('definition')[1].textContent).toMatch(
      /^De lessen bij elk concept\. /,
    );
  });

  it('staat er niet bij een cursus zonder projecten', () => {
    const { container } = render(<ProjectenUitleg leerdoelen={leesLeerdoelen(basis)} />);
    expect(container.innerHTML).toBe('');
  });
});
