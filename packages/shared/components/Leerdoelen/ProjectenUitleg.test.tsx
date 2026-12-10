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
    expect(termen).toEqual(['Wat je maakt', 'Waar je op beoordeeld wordt', 'Wat je daarbij helpt']);
    const [, beoordeeld, hulp] = screen.getAllByRole('definition').map((d) => d.textContent);
    // Python hoort erbij: het eerste blok op de pagina van het niveau.
    expect(beoordeeld).toBe(
      'De concepten van de projecten die je maakt, met Python erbij. Ze staan per project op de pagina van Niveau 1.',
    );
    // De lessen zijn de weg, geen leerdoel. Niet "ze tellen niet mee, je
    // docent kijkt naar je project": de docent kijkt ook tijdens de lessen.
    expect(hulp).toBe(
      'De lessen van fase A tot en met F. Bij een concept staat de les waar je het leert. Die lessen zijn de weg naar een project, geen leerdoel op zich.',
    );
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
    expect(screen.getByText(/Ze staan hieronder: eerst Python, dan per project\./)).toBeTruthy();
  });

  it('noemt zonder hulp in het bestand de lessen bij elk concept', () => {
    render(<ProjectenUitleg leerdoelen={met({})} opPagina />);
    expect(screen.getAllByRole('definition')[2].textContent).toBe(
      'De lessen die bij een concept staan. Die lessen zijn de weg naar een project, geen leerdoel op zich.',
    );
  });

  it('zegt de regel: wat je voor basis maakt, wat nog voor gevorderd, en wat voor twee telt', () => {
    // Algoritmiek: drie projecten voor basis (twee vaste en één naar keuze),
    // en voor gevorderd nog één. Die regel stond alleen in de koppen van de
    // blokken, verderop op de pagina, en niet op het overzicht.
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: ['Shopping', 'Tic-Tac-Toe', 'Nim', 'Degrees', 'Traffic'].map((label) => ({
        id: label.toLowerCase(),
        label,
      })),
      concepten: [
        { id: 'a', onderwerp: 'shopping', concept: 'a', 1: 'basis' },
        { id: 'b', onderwerp: 'tic-tac-toe', concept: 'b', 1: 'basis' },
        { id: 'c', onderwerp: 'nim', concept: 'c', 1: 'gevorderd' },
        { id: 'd', onderwerp: 'degrees', concept: 'd', 1: 'gevorderd' },
        { id: 'e', onderwerp: 'traffic', concept: 'e', 1: 'gevorderd' },
      ],
      projecten: {
        niveau: '1',
        basis: ['shopping', 'tic-tac-toe'],
        keuze: {
          onderwerpen: ['nim', 'degrees', 'traffic'],
          basis: 1,
          gevorderd: 1,
          dubbel: ['traffic'],
        },
      },
    });
    render(<ProjectenUitleg leerdoelen={l} opPagina />);
    expect(screen.getAllByRole('definition')[0].textContent).toBe(
      'Voor basis drie projecten: Shopping, Tic-Tac-Toe en één naar keuze. Voor gevorderd maak je er nog één naar keuze bij. Je kiest uit Nim, Degrees en Traffic. Traffic telt voor twee: kies je dat, dan heb je gevorderd.',
    );
  });

  it('zegt zonder keuze alleen wat iedereen maakt', () => {
    render(<ProjectenUitleg leerdoelen={met({})} opPagina />);
    expect(screen.getAllByRole('definition')[0].textContent).toBe('Voor basis: Shopping.');
  });

  it('linkt naar de pagina met de route, als de cursus die noemt', () => {
    // "Fase A tot en met F" stond er zonder uitleg en zonder link.
    const l = met({ hulp: 'de lessen van fase A tot en met F', route: 'machine-learning' });
    l.projecten = {
      ...l.projecten,
      route: { id: 'machine-learning', titel: 'Machine learning', pad: '/a/docs/machine-learning' },
    } as typeof l.projecten;
    render(<ProjectenUitleg leerdoelen={l} opPagina />);
    expect(screen.getByRole('link', { name: 'Machine learning' }).getAttribute('href')).toBe(
      '/a/docs/machine-learning',
    );
    expect(screen.getAllByRole('definition')[2].textContent).toMatch(
      /Hoe ze op elkaar volgen, staat op Machine learning\.$/,
    );
  });

  it('staat er niet bij een cursus zonder projecten', () => {
    const { container } = render(<ProjectenUitleg leerdoelen={leesLeerdoelen(basis)} />);
    expect(container.innerHTML).toBe('');
  });
});
