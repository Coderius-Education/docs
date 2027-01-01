// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Gelukt from '../Gelukt';
import { ANKER, sleutel } from '../Gelukt/opslag';
import WaarBenJe from './index';
import { VOORTGANG } from './voortgang';

// react-dom/server heeft hier geen types (zoals in LesTabs/Naast.test.tsx).
const { renderToString } = (await import('react-dom/server' as string)) as {
  renderToString: (el: React.ReactElement) => string;
};

// Het kaartje bovenaan een stap van Online zetten, met Al gelukt en Nu erbij.
// De gegevens staan in voortgang.ts (voortgang.test.ts); hier wat de leerling
// ziet: de link naar elke stap waar deze op bouwt, het vinkje uit het
// groene blok van die stap, en wat de HTML van de build zegt vóór het laden.

const DATABASES = '/fullstack/docs/online/docker/databases';

vi.mock('@docusaurus/plugin-content-docs/client', () => ({
  useDoc: () => ({ metadata: { id: 'online/docker/volume' } }),
  useDocsSidebar: () => ({
    items: [
      {
        type: 'category',
        items: [
          { type: 'link', href: DATABASES, docId: 'online/docker/databases' },
          {
            type: 'link',
            href: '/fullstack/docs/online/docker/niet-als-root',
            docId: 'online/docker/niet-als-root',
          },
        ],
      },
    ],
  }),
}));

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Hier bouw je op en Nu erbij in het kaartje', () => {
  it('noemt de stappen waar deze op bouwt, met een link en het vinkje uit Gelukt', () => {
    localStorage.setItem(sleutel(DATABASES), 'ja');
    render(<WaarBenJe />);
    const items = screen.getAllByRole('listitem').filter((li) => li.closest('dd'));
    expect(items).toHaveLength(2);
    expect(screen.getByText('Hier bouw je op')).toBeTruthy();
    // Tussen backticks is code: `/app/data` staat als code in de regel.
    expect(items[0].querySelector('code')?.textContent).toBe('/app/data');
    expect(items[0].textContent).toContain('✓');
    expect(items[0].textContent).toContain('(les 18)');
    expect(items[0].textContent).toContain(', gelukt');
    expect(items[1].textContent).toContain('○');
    expect(items[1].textContent).toContain(', nog niet afgevinkt bij Het werkt');
    // Afgevinkt: naar de les; nog niet: naar het groene blok, waar het vinkje staat.
    expect(screen.getByRole('link', { name: 'les 18' }).getAttribute('href')).toBe(DATABASES);
    expect(screen.getByRole('link', { name: 'les 19' }).getAttribute('href')).toBe(
      `/fullstack/docs/online/docker/niet-als-root#${ANKER}`,
    );
    expect(screen.getByText(VOORTGANG['online/docker/volume'].erbij)).toBeTruthy();
  });

  it('een vinkje dat de leerling in een ander tabblad zet, komt erbij', () => {
    render(<WaarBenJe />);
    expect(screen.queryByText('✓')).toBeNull();
    localStorage.setItem(sleutel(DATABASES), 'ja');
    act(() => {
      window.dispatchEvent(new Event('storage'));
    });
    expect(screen.getByText('✓')).toBeTruthy();
  });

  it('de HTML van de build zegt niet dat een stap nog niet is afgevinkt', () => {
    // De build weet niet wat de leerling afvinkte; een schermlezer hoorde
    // eerst bij iedereen "nog niet afgevinkt" tot de pagina geladen was.
    const html = renderToString(<WaarBenJe />);
    expect(html).toContain('Hier bouw je op');
    expect(html).not.toContain('afgevinkt');
    expect(html).not.toContain(', gelukt');
  });

  it('het groene blok heeft het id waar het kaartje naartoe linkt', () => {
    render(<Gelukt>Je site draait.</Gelukt>);
    expect(document.getElementById(ANKER)?.textContent).toContain('Je site draait.');
  });
});
