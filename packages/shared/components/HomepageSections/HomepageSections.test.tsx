// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zetCursus } from '../../nep-docusaurus/context';
import { SITES_BY_ID } from '../../sites';
import ManagedHomepage from '../ManagedHomepage';
import { Button, Buttons, Card, Columns, Divider, Hero, Picture, Section } from './index';

// De homepage van een cursus: een mdx-bestand met deze onderdelen, in de
// pagina die ManagedHomepage eromheen zet.

vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'));
vi.mock('@docusaurus/useBaseUrl', () => import('../../nep-docusaurus/useBaseUrl'));

beforeEach(() => zetCursus('python'));
afterEach(cleanup);

describe('Hero', () => {
  it('neemt de titel en de ondertitel van de cursus, tenzij de pagina ze geeft', () => {
    render(<Hero />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(SITES_BY_ID.python.label);
    expect(screen.getByText(SITES_BY_ID.python.description)).toBeTruthy();
    cleanup();
    render(<Hero title="Welkom" tagline="Begin hier" variant="plain" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Welkom' })).toBeTruthy();
    expect(screen.getByText('Begin hier')).toBeTruthy();
  });
});

describe('Section, Columns en Divider', () => {
  it('heeft alleen een kop als er een titel is', () => {
    render(<Section>inhoud</Section>);
    expect(screen.queryByRole('heading')).toBeNull();
    cleanup();
    render(<Section title="Leren" subtitle="Hoe het werkt" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Leren' })).toBeTruthy();
  });

  it('houdt het aantal kolommen tussen een en vier', () => {
    const { container } = render(
      <>
        <Columns count={0} />
        <Columns count={9} />
        <Columns />
        <Divider />
      </>,
    );
    expect(
      Array.from(container.querySelectorAll<HTMLElement>('div')).map((d) =>
        d.style.getPropertyValue('--homepage-columns'),
      ),
    ).toEqual(['1', '4', '3']);
    expect(container.querySelector('hr')).not.toBeNull();
  });
});

describe('Card', () => {
  it('is met een adres in zijn geheel een link, zonder adres niet', () => {
    render(
      <Card title="Basis" href="/docs/basis">
        Begin hier
      </Card>,
    );
    expect(screen.getByRole('link', { name: 'Basis Begin hier' }).getAttribute('href')).toBe(
      '/docs/basis',
    );
    cleanup();
    render(<Card title="Basis" />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('de knop i noemt zijn kaart, en opent en sluit de uitleg', () => {
    // Met alleen "Meer informatie" hoorde een schermlezer op een homepage met
    // drie kaarten drie keer dezelfde knop.
    render(<Card title="Basis" href="/docs/basis" info="Duurt drie lessen" />);
    const knop = screen.getByRole('button', { name: 'Meer informatie over Basis' });
    expect(knop.closest('a')).toBeNull();
    expect(screen.queryByText('Duurt drie lessen')).toBeNull();
    fireEvent.click(knop);
    expect(knop.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Duurt drie lessen')).toBeTruthy();
    fireEvent.click(knop);
    expect(screen.queryByText('Duurt drie lessen')).toBeNull();
  });
});

describe('Button en Picture', () => {
  it('een knop is een link, en een plaatje krijgt het pad van de cursus', () => {
    render(
      <Buttons>
        <Button href="/docs/intro" variant="primary" size="sm">
          Start
        </Button>
        <Picture src="/img/a.png" alt="Een lijst" caption="Lijsten" />
      </Buttons>,
    );
    expect(screen.getByRole('link', { name: 'Start' }).className).toBe(
      'button button--primary button--sm',
    );
    expect(screen.getByRole('img', { name: 'Een lijst' }).getAttribute('src')).toBe(
      '/python/img/a.png',
    );
    expect(screen.getByText('Lijsten')).toBeTruthy();
  });
});

describe('ManagedHomepage', () => {
  const Inhoud = () => <h1>Hallo</h1>;
  const pagina = () => document.querySelector('[data-titel]') as HTMLElement;

  it('zet de inhoud in een pagina met de titel van de cursus', () => {
    render(<ManagedHomepage Content={Inhoud} />);
    expect(pagina().dataset.titel).toBe(SITES_BY_ID.python.label);
    // De klasse waar de opmaak de homepage in één scherm mee houdt.
    expect(screen.getByRole('heading').closest('.coderius-homepage')).not.toBeNull();
  });

  it('wat de pagina zelf zegt, gaat voor', () => {
    render(
      <ManagedHomepage
        Content={Inhoud}
        frontMatter={{ title: 'Eigen titel', description: 'Eigen zin', slug: '/' }}
      />,
    );
    expect(pagina().dataset).toMatchObject({ titel: 'Eigen titel', omschrijving: 'Eigen zin' });
  });

  it('een homepage op een ander adres stopt de build', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(<ManagedHomepage Content={Inhoud} frontMatter={{ slug: '/start' }} />),
    ).toThrow('Homepage slug must be /');
  });
});
