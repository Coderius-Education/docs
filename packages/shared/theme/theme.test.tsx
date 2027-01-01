// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBuren } from '../components/LesTabs/buren';
import { zetCursus } from '../nep-docusaurus/context';
import { themaProps } from '../nep-docusaurus/thema';
import { zetThemeConfig } from '../nep-docusaurus/theme-common';
import KopZonderIcoon from './DocCard/Heading';
import DocPaginator from './DocPaginator';
import Main from './DocRoot/Layout/Main';
import DocSidebarItems from './DocSidebarItems';
import Footer, { LICENTIE } from './Footer';

// De wikkels om het thema van Docusaurus: wat ze doorgeven, en wat ze erbij
// zetten. Het thema zelf is nagemaakt (nep-docusaurus/thema.tsx).

vi.mock('@docusaurus/useBaseUrl', () => import('../nep-docusaurus/useBaseUrl'));

const CODE = 'abcdef2345';
const KLAS = {
  code: CODE,
  naam: '4H1',
  vak: 'informatica',
  intro: '',
  groepen: [],
  cursussen: { python: { volgorde: ['cat:lijsten', 'cat:basis'], verborgen: ['cat:klassen'] } },
};
const hoofdstuk = (map: string) => ({
  type: 'category',
  label: map,
  items: [{ type: 'link', label: map, docId: `${map}/een`, href: `/docs/${map}/een` }],
});
const ITEMS = ['basis', 'lijsten', 'klassen'].map(hoofdstuk);

beforeEach(() => {
  zetCursus('python');
  // useKlas vraagt een klas één keer per pagina; elke test is een nieuwe pagina.
  vi.resetModules();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  document.cookie = 'cdx_klas=; Max-Age=0; path=/';
  document.documentElement.removeAttribute('data-klas-klaar');
  vi.unstubAllGlobals();
});

function inKlas(status = 200) {
  document.cookie = `cdx_klas=${CODE}; path=/`;
  const vraag = vi.fn(async () => ({ status, ok: status === 200, json: async () => KLAS }));
  vi.stubGlobal('fetch', vraag);
  return vraag;
}
const rust = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const labels = (vak: HTMLElement) =>
  (themaProps(vak).items as { label: string }[]).map((i) => i.label);

describe('de sidebar', () => {
  it('toont zonder klas elk hoofdstuk, en laat de lijst weer zien', async () => {
    const { container } = render(<DocSidebarItems level={1} items={ITEMS} />);
    await rust();
    expect(labels(container)).toEqual(['basis', 'lijsten', 'klassen']);
    expect(document.documentElement.hasAttribute('data-klas-klaar')).toBe(true);
  });

  it('toont met een klas wat de docent koos, in die volgorde', async () => {
    const { default: Items } = await import('./DocSidebarItems');
    inKlas();
    const { container } = render(<Items level={1} items={ITEMS} />);
    // Tot de klas er is, houdt de opmaak de lijst dicht.
    expect(document.documentElement.hasAttribute('data-klas-klaar')).toBe(false);
    await rust();
    expect(labels(container)).toEqual(['lijsten', 'basis']);
  });

  it('raakt een diepere laag niet aan', async () => {
    const { default: Items } = await import('./DocSidebarItems');
    const vraag = inKlas();
    const { container } = render(<Items level={2} items={ITEMS} />);
    await rust();
    expect(labels(container)).toEqual(['basis', 'lijsten', 'klassen']);
    expect(vraag).not.toHaveBeenCalled();
  });
});

describe('de balk van de klas', () => {
  it('staat er alleen met een klas, met de weg terug', async () => {
    const { container } = render(<Main>les</Main>);
    await rust();
    expect(container.textContent).toBe('les');
    cleanup();
    const { default: MetKlas } = await import('./DocRoot/Layout/Main');
    inKlas();
    render(<MetKlas>les</MetKlas>);
    await rust();
    expect(screen.getByRole('note').textContent).toContain('Je kijkt als klas 4H1');
    expect(screen.getByRole('link').getAttribute('href')).toBe(`/klas/${CODE}`);
    expect(screen.getByRole('button', { name: 'Verlaten' })).toBeTruthy();
  });

  it('bestaat de klas niet meer, dan is ook het cookie weg', async () => {
    const { default: MetKlas } = await import('./DocRoot/Layout/Main');
    inKlas(404);
    const { container } = render(<MetKlas>les</MetKlas>);
    await rust();
    expect(container.textContent).toBe('les');
    expect(document.cookie).not.toContain(CODE);
  });
});

describe('de paginator', () => {
  it('geeft de lessen ervoor en erna ook aan de tabbladen, en ruimt ze op', () => {
    const Buren = () => <pre>{JSON.stringify(useBuren())}</pre>;
    const gezien = () => JSON.parse(document.querySelector('pre')?.textContent ?? '');
    const les = (title: string) => ({ title, permalink: `/docs/${title}` });
    const { container, rerender } = render(
      <>
        <Buren />
        <DocPaginator previous={les('een')} next={les('drie')} />
      </>,
    );
    expect(gezien()).toEqual({
      vorige: { titel: 'een', adres: '/docs/een' },
      volgende: { titel: 'drie', adres: '/docs/drie' },
    });
    expect(themaProps(container)).toMatchObject({ previous: les('een'), next: les('drie') });
    // Een pagina zonder paginator heeft geen lessen ervoor en erna.
    rerender(<Buren />);
    expect(gezien()).toEqual({});
  });
});

describe('een kaart op een overzichtspagina', () => {
  it('heeft geen icoon, en het nummer staat weer in de titel', () => {
    const { container } = render(
      <KopZonderIcoon item={{ label: '3. Acties' }} title=". Acties" icon="3" />,
    );
    expect(themaProps(container)).toMatchObject({ title: '3. Acties' });
    expect(themaProps(container).icon).toBeUndefined();
  });
});

describe('de footer', () => {
  const kolom = (title: string, ...items: string[]) => ({
    title,
    items: items.map((label) => ({ label, href: `/${label}` })),
  });

  it('heeft links de cursus, rechts Coderius en in het midden de licentie', () => {
    zetThemeConfig({
      footer: { links: [kolom('Cursus', 'Leerdoelen', 'Docenten'), kolom('Coderius', 'Privacy')] },
    });
    render(<Footer />);
    const tekst = (naam: string) => screen.getByRole('navigation', { name: naam }).textContent;
    expect(tekst('Cursus')).toBe('LeerdoelenDocenten');
    expect(tekst('Coderius')).toBe('Privacy');
    const licentie = screen.getByRole('link', { name: /Licentie/ });
    expect(licentie.getAttribute('href')).toBe(LICENTIE.url);
    expect(licentie.querySelector('img')?.getAttribute('src')).toBe('/python/img/cc-by-nc.svg');
  });

  it('een lege kolom is geen navigatie, en zonder footer staat er niets', () => {
    zetThemeConfig({ footer: { links: [kolom('Cursus')] } });
    render(<Footer />);
    expect(screen.queryByRole('navigation')).toBeNull();
    cleanup();
    zetThemeConfig({});
    expect(render(<Footer />).container.textContent).toBe('');
  });
});
