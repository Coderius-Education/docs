// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { leesLeerdoelen } from '../../leerdoelen';
import Niveau from './Niveau';

// De concepten van één niveau, met bij elk dat anders is dan het niveau
// ervoor een labeltje. Een concept dat terugkwam (robotica: continue op 1 en
// 4, niet op 3) heette eerst "nieuw", terwijl de vergelijking "weer erbij" zei.

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(cleanup);

const leerdoelen = leesLeerdoelen({
  niveaus: ['1', '3', '4'],
  onderwerpen: [{ id: 'py', label: 'Python' }],
  concepten: [
    {
      id: 'continue',
      onderwerp: 'py',
      concept: 'continue',
      1: 'gevorderd',
      3: null,
      4: 'gevorderd',
    },
    { id: 'lijst', onderwerp: 'py', concept: 'een lijst', 1: 'gevorderd', 3: 'basis', 4: 'basis' },
    { id: 'klasse', onderwerp: 'py', concept: 'een klasse', 1: null, 3: null, 4: 'basis' },
  ],
});

describe('Niveau', () => {
  it('zet wat een concept op het niveau ervoor was erbij', () => {
    render(<Niveau leerdoelen={leerdoelen} niveau="3" />);
    expect(screen.getByText('was gevorderd op Niveau 1')).toBeTruthy();
  });

  it('noemt een concept dat terugkomt weer erbij, en alleen een echt nieuw concept nieuw', () => {
    render(<Niveau leerdoelen={leerdoelen} niveau="4" />);
    expect(screen.getByText('weer erbij, was gevorderd op Niveau 1')).toBeTruthy();
    expect(screen.getAllByText('nieuw')).toHaveLength(1);
  });

  it('zet nieuw bij een onderwerp dat begint, niet bij elke rij', () => {
    // Fullstack niveau 3: Linux, Veiligheid en Online zetten beginnen daar,
    // en elke rij had het label nieuw.
    const l = leesLeerdoelen({
      niveaus: ['1', '2'],
      onderwerpen: [
        { id: 'py', label: 'Python' },
        { id: 'lx', label: 'Linux' },
      ],
      concepten: [
        { id: 'a', onderwerp: 'py', concept: 'een lijst', 1: 'basis', 2: 'basis' },
        { id: 'b', onderwerp: 'py', concept: 'een klasse', 1: null, 2: 'basis' },
        { id: 'c', onderwerp: 'lx', concept: 'cd en ls', 1: null, 2: 'basis' },
        { id: 'd', onderwerp: 'lx', concept: 'ssh', 1: null, 2: 'gevorderd' },
      ],
    });
    render(<Niveau leerdoelen={l} niveau="2" />);
    expect(screen.getByRole('heading', { name: /Linux/ }).textContent).toContain(
      'nieuw op Niveau 2',
    );
    expect(screen.getByRole('heading', { name: /Python/ }).textContent).not.toContain('nieuw');
    // Alleen de klasse, nieuw in een onderwerp dat er al was.
    expect(screen.getAllByText('nieuw')).toHaveLength(1);
  });

  it('heeft op het eerste niveau geen labeltjes', () => {
    render(<Niveau leerdoelen={leerdoelen} niveau="1" />);
    expect(screen.queryByText(/^was |^nieuw$|weer erbij/)).toBeNull();
  });

  it('toont een niveau met projecten in blokken: wat elk project gebruikt, wat iedereen maakt, de keuze', () => {
    // Algoritmiek, niveau 1. De moeilijkheid volgt het project, dus geen
    // tabel met een lege kolom per project. Python, wat elk project gebruikt,
    // staat bovenaan als eigen blok: als tabel onder de projecten stond
    // achteraan wat je overal nodig hebt.
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: [
        { id: 'py', label: 'Python' },
        { id: 'shop', label: 'Shopping' },
        { id: 'nim', label: 'Nim' },
        { id: 'traffic', label: 'Traffic' },
      ],
      concepten: [
        {
          id: 'lijst',
          onderwerp: 'py',
          concept: 'een lijst',
          1: 'basis',
          gebruiktIn: ['shop', 'nim', 'traffic'],
        },
        {
          id: 'while',
          onderwerp: 'py',
          concept: 'de while-loop',
          1: 'basis',
          gebruiktIn: ['nim', 'traffic'],
        },
        { id: 'csv', onderwerp: 'shop', concept: 'een CSV inlezen', 1: 'basis' },
        { id: 'beloning', onderwerp: 'nim', concept: 'beloning en straf', 1: 'gevorderd' },
        { id: 'lagen', onderwerp: 'traffic', concept: 'een netwerk met lagen', 1: 'gevorderd' },
      ],
      projecten: {
        niveau: '1',
        basis: ['shop'],
        gevorderd: { aantal: 2, onderwerpen: ['nim', 'traffic'], dubbel: ['traffic'] },
        start: { shop: 'shop/start' },
      },
    });
    l.projecten = {
      ...l.projecten,
      start: { shop: { id: 'shop/start', titel: 'Aan de slag met Shopping', pad: '/a/shop' } },
    } as typeof l.projecten;
    render(<Niveau leerdoelen={l} niveau="1" kop="h2" />);
    const koppen = screen.getAllByRole('heading').map((h) => `${h.tagName} ${h.textContent}`);
    expect(koppen).toEqual([
      'H2 Basis Python in de projecten',
      'H2 Basis Dit project maakt iedereen',
      'H3 ShoppingBasis',
      'H2 Gevorderd Kies er twee projecten bij',
      'H3 NimGevorderd',
      'H3 TrafficGevorderdtelt voor twee',
    ]);
    expect(
      screen.getByRole('link', { name: 'Aan de slag met Shopping' }).getAttribute('href'),
    ).toBe('/a/shop');
    // Elk blok is een regio met een naam, en elke kaart draagt zelf het label
    // van zijn blok: halverwege de pagina zie je nog in welk deel je zit.
    const basis = screen.getByRole('region', { name: /Basis Dit project maakt iedereen/ });
    const gevorderd = screen.getByRole('region', { name: /Gevorderd Kies er twee projecten bij/ });
    const kaarten = (blok: HTMLElement) =>
      Array.from(blok.querySelectorAll<HTMLElement>('[data-project]')).map((k) => [
        k.dataset.project,
        within(k).getByRole('heading').textContent,
      ]);
    expect(kaarten(basis)).toEqual([['shop', 'ShoppingBasis']]);
    expect(kaarten(gevorderd)).toEqual([
      ['nim', 'NimGevorderd'],
      ['traffic', 'TrafficGevorderdtelt voor twee'],
    ]);
    // Wat voor twee telt, staat ook in de balk van Gevorderd, in een zin.
    expect(within(gevorderd).getByText('Traffic telt voor twee.')).toBeTruthy();
    expect(within(basis).queryByText(/telt voor twee/)).toBeNull();
    // Python is een blok in dezelfde vorm, met zijn concepten als lijst: geen
    // tabel meer op een niveau met projecten. Bij elk concept staat in welke
    // projecten je het gebruikt: "gebruik je in elk project" klopte niet voor
    // de while-loop, die in geen van de verplichte projecten zit.
    const python = screen.getByRole('region', { name: /Basis Python in de projecten/ });
    expect(
      within(python)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['een lijstIn elk project', 'de while-loopIn Nim en Traffic']);
    expect(python.querySelector('[data-project]')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    // En elke kaart noemt de Python van dat project.
    const gebruikt = (blok: HTMLElement, project: string) => {
      const vak = blok.querySelector<HTMLElement>(`[data-project="${project}"] [data-gebruikt]`);
      return vak ? Array.from(vak.children).map((k) => k.textContent) : null;
    };
    expect(gebruikt(basis, 'shop')).toEqual(['Python in dit project', 'een lijst']);
    expect(gebruikt(gevorderd, 'nim')).toEqual(['Python in dit project', 'een lijstde while-loop']);
  });

  it('zet bij een onderwerp met meer moeilijkheden het label boven elke lijst', () => {
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: [
        { id: 'py', label: 'Python' },
        { id: 'shop', label: 'Shopping' },
      ],
      concepten: [
        { id: 'lijst', onderwerp: 'py', concept: 'een lijst', 1: 'basis', gebruiktIn: ['shop'] },
        {
          id: 'klasse',
          onderwerp: 'py',
          concept: 'een klasse',
          1: 'gevorderd',
          gebruiktIn: ['shop'],
        },
        { id: 'csv', onderwerp: 'shop', concept: 'een CSV inlezen', 1: 'basis' },
      ],
      projecten: { niveau: '1', basis: ['shop'] },
    });
    render(<Niveau leerdoelen={l} niveau="1" kop="h2" />);
    const python = screen.getByRole('region', { name: 'Python in de projecten' });
    expect(python.textContent).toBe(
      'Python in de projectenBasiseen lijstIn elk projectGevorderdeen klasseIn elk project',
    );
  });

  it('een niveau zonder projecten heeft geen blok en geen kaart, en houdt zijn tabel', () => {
    const { container } = render(<Niveau leerdoelen={leerdoelen} niveau="1" />);
    expect(screen.queryByRole('region')).toBeNull();
    expect(container.querySelector('[data-project]')).toBeNull();
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });
});
