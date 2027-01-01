// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zetCursus } from '../../nep-docusaurus/context';
import { SITES_BY_ID, routeUrl, sitesOfSubject } from '../../sites';
import CursussenPage from '../Leerlijnen/CursussenPage';
import Voorkennis from '../Voorkennis';
import SiteLink from './index';

// Drie onderdelen die naar een andere cursus kunnen wijzen: een losse link, het
// blok met voorkennis en het overzicht van de cursussen. Binnen de eigen
// cursus is het een link van Docusaurus (die zet de baseUrl ervoor), daarbuiten
// het adres uit de registry in een nieuw tabblad.

vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'));

beforeEach(() => zetCursus('python'));
afterEach(cleanup);

const link = (naam: string | RegExp) => screen.getByRole('link', { name: naam });
const isIntern = (a: HTMLElement) => a.hasAttribute('data-link');

describe('SiteLink', () => {
  it('een andere cursus: het adres uit de registry, in een nieuw tabblad', () => {
    render(
      <SiteLink site="editor" to="/git/vscode/">
        Git
      </SiteLink>,
    );
    expect(link('Git').getAttribute('href')).toBe(routeUrl('editor', '/git/vscode/'));
    expect(link('Git').getAttribute('target')).toBe('_blank');
    expect(link('Git').getAttribute('rel')).toContain('noopener');
  });

  it('de eigen cursus: een gewone link, ook als de cursus erbij staat', () => {
    render(
      <>
        <SiteLink to="/docs/een">een</SiteLink>
        <SiteLink site="python" to="/docs/twee">
          twee
        </SiteLink>
      </>,
    );
    for (const naam of ['een', 'twee']) {
      expect(isIntern(link(naam))).toBe(true);
      expect(link(naam).getAttribute('href')).toBe(`/docs/${naam}`);
      expect(link(naam).getAttribute('target')).toBeNull();
    }
  });
});

describe('Voorkennis', () => {
  it('is dicht, en noemt de onderwerpen al in de kop', () => {
    render(
      <Voorkennis
        items={[
          { to: '/docs/lijsten', label: 'Lijsten' },
          { site: 'web', to: '/docs/html', label: 'HTML' },
        ]}
      />,
    );
    const blok = screen.getByRole('group') as HTMLDetailsElement;
    expect(blok.open).toBe(false);
    expect(blok.querySelector('summary')?.textContent).toBe(
      'Hier bouw je op verder: Lijsten en HTML',
    );
  });

  it('zet alleen bij een andere cursus de naam ervoor', () => {
    render(
      <Voorkennis
        items={[
          { site: 'python', to: '/docs/lijsten', label: 'Lijsten' },
          { site: 'web', to: '/docs/html', label: 'HTML' },
        ]}
      />,
    );
    const rijen = Array.from(document.querySelectorAll('li')).map((li) => li.textContent);
    expect(rijen).toEqual(['Lijsten', `${SITES_BY_ID.web.label} HTML`]);
    expect(isIntern(document.querySelectorAll('li a')[0] as HTMLElement)).toBe(true);
    expect(document.querySelectorAll('li a')[1].getAttribute('href')).toBe(
      routeUrl('web', '/docs/html'),
    );
  });

  it('zonder onderwerpen staat er niets', () => {
    const { container } = render(<Voorkennis />);
    expect(container.textContent).toBe('');
  });
});

describe('het overzicht van de cursussen', () => {
  it('toont elke cursus van het vak, en alleen de eigen cursus als "je bent hier"', () => {
    render(<CursussenPage />);
    const cursussen = sitesOfSubject('informatica');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(cursussen.length);
    const hier = screen.getAllByText('je bent hier');
    expect(hier).toHaveLength(1);
    const kaart = hier[0].closest('a') as HTMLElement;
    expect(isIntern(kaart)).toBe(true);
    expect(kaart.textContent).toContain(SITES_BY_ID.python.label);
    for (const s of cursussen.filter((c) => c.id !== 'python'))
      expect(document.querySelector(`a[href="${s.url}"]`)?.textContent, s.id).toContain(s.label);
  });
});
