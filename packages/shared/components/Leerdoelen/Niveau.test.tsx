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

  it('toont een niveau met projecten in blokken: Python, wat iedereen maakt, en waaruit je kiest', () => {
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
        keuze: { onderwerpen: ['nim', 'traffic'], basis: 1, gevorderd: 1, dubbel: ['traffic'] },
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
      'H2 Basis Python waarop je beoordeeld wordt',
      'H2 Basis Dit project maakt iedereen',
      'H3 ShoppingBasis',
      'H2 Keuze Kies er één bij voor basis, en nog één voor gevorderd',
      'H3 NimKeuze',
      'H3 TrafficKeuzetelt voor twee projecten',
    ]);
    expect(
      screen.getByRole('link', { name: 'Aan de slag met Shopping' }).getAttribute('href'),
    ).toBe('/a/shop');
    // Elk blok is een regio met een naam, en elke kaart draagt zelf het label
    // van zijn blok: halverwege de pagina zie je nog in welk deel je zit.
    const basis = screen.getByRole('region', { name: /Basis Dit project maakt iedereen/ });
    // Een keuzeproject is basis of gevorderd naar wat je kiest: het label is
    // Keuze, niet Gevorderd.
    const gevorderd = screen.getByRole('region', { name: /Keuze Kies er één bij voor basis/ });
    const kaarten = (blok: HTMLElement) =>
      Array.from(blok.querySelectorAll<HTMLElement>('[data-project]')).map((k) => [
        k.dataset.project,
        within(k).getByRole('heading').textContent,
      ]);
    expect(kaarten(basis)).toEqual([['shop', 'ShoppingBasis']]);
    expect(kaarten(gevorderd)).toEqual([
      ['nim', 'NimKeuze'],
      ['traffic', 'TrafficKeuzetelt voor twee projecten'],
    ]);
    // Wat voor twee telt, staat ook in de balk, met wat dat betekent.
    expect(
      within(gevorderd).getByText('Traffic telt voor twee: kies je dat, dan heb je gevorderd.'),
    ).toBeTruthy();
    expect(within(basis).queryByText(/telt voor twee/)).toBeNull();
    // Python is een blok in dezelfde vorm, met zijn concepten als lijst: geen
    // tabel meer op een niveau met projecten. Bij elk concept staat in welke
    // projecten je het gebruikt: "gebruik je in elk project" klopte niet voor
    // de while-loop, die in geen van de verplichte projecten zit.
    const python = screen.getByRole('region', { name: /Basis Python waarop je beoordeeld wordt/ });
    expect(
      within(python)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['een lijstVoor elk project', 'de while-loopVoor Nim en Traffic']);
    expect(python.querySelector('[data-project]')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    // En elke kaart noemt de Python van dat project: wat voor elk project
    // geldt in één zin (het staat al bovenaan), en als label alleen wat dit
    // project erbij heeft. Met de hele rij in elke kaart waren vier van de
    // vijf labels op de pagina overal dezelfde.
    const gebruikt = (blok: HTMLElement, project: string) => {
      const vak = blok.querySelector<HTMLElement>(`[data-project="${project}"] [data-gebruikt]`);
      return vak ? Array.from(vak.children).map((k) => k.textContent) : null;
    };
    expect(gebruikt(basis, 'shop')).toEqual([
      'Python bij dit project: wat voor elk project geldt (zie bovenaan).',
    ]);
    expect(gebruikt(gevorderd, 'nim')).toEqual([
      'Python bij dit project: wat voor elk project geldt (zie bovenaan), en ook',
      'de while-loop',
    ]);
    // Een kaart heeft een eigen adres, om naar één project te linken.
    expect(gevorderd.querySelector('#project-traffic')?.getAttribute('data-project')).toBe(
      'traffic',
    );
  });

  it('geeft een blok een eigen id, ook als een onderwerp basis of keuze heet', () => {
    // De blokken heetten `<id>-basis` en `<id>-<onderwerp>`: een onderwerp
    // met het id basis gaf twee keer hetzelfde id, en de naam van het tweede
    // blok wees naar de kop van het eerste.
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: [
        { id: 'basis', label: 'Python' },
        { id: 'shop', label: 'Shopping' },
      ],
      concepten: [
        { id: 'lijst', onderwerp: 'basis', concept: 'een lijst', 1: 'basis', gebruiktIn: ['shop'] },
        { id: 'csv', onderwerp: 'shop', concept: 'een CSV inlezen', 1: 'basis' },
      ],
      projecten: { niveau: '1', basis: ['shop'] },
    });
    const { container } = render(<Niveau leerdoelen={l} niveau="1" kop="h2" />);
    const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      screen
        .getAllByRole('region')
        .map((r) => r.getAttribute('aria-label') ?? r.textContent?.slice(0, 12)),
    ).toHaveLength(2);
    expect(screen.getByRole('region', { name: /Dit project maakt iedereen/ })).toBeTruthy();
  });

  it('zet in een kaart het label Expert bij een concept op expert', () => {
    // De kaart draagt het label Keuze; zonder dit stond expert nergens op de
    // pagina, terwijl de inleiding de expert-concepten wel noemt.
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: [
        { id: 'shop', label: 'Shopping' },
        { id: 'nim', label: 'Nim' },
      ],
      concepten: [
        { id: 'csv', onderwerp: 'shop', concept: 'een CSV inlezen', 1: 'basis' },
        { id: 'beloning', onderwerp: 'nim', concept: 'beloning', 1: 'gevorderd' },
        { id: 'diep', onderwerp: 'nim', concept: 'diep leren', 1: 'expert' },
      ],
      projecten: { niveau: '1', basis: ['shop'], keuze: { onderwerpen: ['nim'], gevorderd: 1 } },
    });
    render(<Niveau leerdoelen={l} niveau="1" kop="h2" />);
    const nim = screen.getByRole('region', {
      name: /Keuze Kies er één project bij voor gevorderd/,
    });
    expect(
      within(nim)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['beloning', 'diep leren Expert']);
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
    const python = screen.getByRole('region', { name: 'Python waarop je beoordeeld wordt' });
    expect(python.textContent).toBe(
      'Python waarop je beoordeeld wordtBasiseen lijstVoor elk projectGevorderdeen klasseVoor elk project',
    );
  });

  it('een niveau zonder projecten heeft geen blok en geen kaart, en houdt zijn tabel', () => {
    const { container } = render(<Niveau leerdoelen={leerdoelen} niveau="1" />);
    expect(screen.queryByRole('region')).toBeNull();
    expect(container.querySelector('[data-project]')).toBeNull();
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });
});
