// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FoutMelding, { type FoutUitleg } from './index';

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const UITLEG: FoutUitleg = {
  soorten: { NameError: '/hulp#nameerror' },
  lezen: { to: '/hulp#zelf-oplossen', label: 'Zo los je zelf een fout op' },
  anders: { to: '/hulp#foutmeldingen', label: 'Fouten die vaak voorkomen' },
};

let inBeeld: ReturnType<typeof vi.fn>;
beforeEach(() => {
  inBeeld = vi.fn();
  Element.prototype.scrollIntoView = inBeeld as unknown as Element['scrollIntoView'];
});
afterEach(cleanup);

const links = (el: Element) =>
  Array.from(el.querySelectorAll('a')).map((a) => [
    a.textContent,
    a.getAttribute('href'),
    a.getAttribute('target'),
  ]);

// De melding boven een oefenveld bij een fout (play en python). De
// opdrachtgever: midden boven, alleen als er een fout is, met links naar hoe
// je de fout begrijpt en oplost.
describe('de melding boven een oefenveld', () => {
  it('is er niet zonder fout', () => {
    const { container } = render(<FoutMelding fout={null} uitleg={UITLEG} />);
    expect(container.firstChild).toBeNull();
    expect(inBeeld).not.toHaveBeenCalled();
  });

  it('noemt de regel en de fout, en linkt naar de uitleg van de cursus', () => {
    const fout = { tekst: "NameError: name 'x' is not defined", soort: 'NameError', regel: 3 };
    const { container } = render(<FoutMelding fout={fout} uitleg={UITLEG} />);
    const melding = container.querySelector('[data-fout-melding]') as HTMLElement;
    expect(melding.getAttribute('role')).toBe('alert');
    expect(melding.textContent).toContain("Fout op regel 3: NameError: name 'x' is not defined");
    // In een nieuw tabblad: de les en de uitvoer blijven staan.
    expect(links(melding)).toEqual([
      ['Wat betekent NameError?', '/hulp#nameerror', '_blank'],
      ['Zo los je zelf een fout op', '/hulp#zelf-oplossen', '_blank'],
    ]);
  });

  it('een soort zonder eigen uitleg linkt naar de fouten die vaak voorkomen', () => {
    const fout = { tekst: 'RecursionError: te diep', soort: 'RecursionError', regel: 2 };
    const { container } = render(<FoutMelding fout={fout} uitleg={UITLEG} />);
    expect(links(container).map((l) => l[1])).toEqual([
      '/hulp#foutmeldingen',
      '/hulp#zelf-oplossen',
    ]);
  });

  // In web is de soort de naam van wat de pagina van de leerling gooide. Een
  // naam die elk object al heeft ("constructor"), gaf een functie als adres.
  it('een soort die geen sleutel van de lijst is, linkt naar de algemene lijst', () => {
    for (const soort of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      const { container } = render(
        <FoutMelding fout={{ tekst: `${soort}: x`, soort, regel: 1 }} uitleg={UITLEG} />,
      );
      expect(links(container)).toEqual([
        ['Fouten die vaak voorkomen', '/hulp#foutmeldingen', '_blank'],
        ['Zo los je zelf een fout op', '/hulp#zelf-oplossen', '_blank'],
      ]);
      cleanup();
    }
  });

  it('zonder regel zegt hij alleen de fout', () => {
    const fout = { tekst: 'KeyboardInterrupt', soort: 'KeyboardInterrupt', regel: null };
    const { container } = render(<FoutMelding fout={fout} uitleg={UITLEG} />);
    expect(container.textContent).toContain('Er ging iets mis: KeyboardInterrupt');
  });

  // Het oefenveld van web heeft meer bestanden: regel 3 zegt daar niets
  // zonder het bestand erbij.
  it('noemt het bestand bij de regel, in een veld met meer bestanden', () => {
    const fout = { tekst: 'TypeError: x is not a function', soort: 'TypeError', regel: 3 };
    const { container, rerender } = render(
      <FoutMelding fout={{ ...fout, bestand: 'script.js' }} uitleg={UITLEG} />,
    );
    expect(container.querySelector('p')?.textContent).toContain(
      'Fout op regel 3 van script.js: TypeError: x is not a function',
    );
    // Alleen het bestand bekend (een accolade vergeten: de browser wijst naar
    // het eind van het bestand): dan het bestand zonder regel.
    rerender(<FoutMelding fout={{ ...fout, regel: null, bestand: 'script.js' }} uitleg={UITLEG} />);
    expect(container.querySelector('p')?.textContent).toContain('Fout in script.js: TypeError');
    // Zonder bestand zoals in python: alleen de regel.
    rerender(<FoutMelding fout={fout} uitleg={UITLEG} />);
    expect(container.querySelector('p')?.textContent).toContain('Fout op regel 3: TypeError');
  });

  it('komt in beeld bij een fout, en opnieuw bij een andere fout', () => {
    const een = { tekst: 'NameError: a', soort: 'NameError', regel: 1 };
    const { rerender } = render(<FoutMelding fout={een} uitleg={UITLEG} />);
    expect(inBeeld).toHaveBeenCalledTimes(1);
    expect(inBeeld).toHaveBeenLastCalledWith({ block: 'nearest' });
    rerender(<FoutMelding fout={{ ...een }} uitleg={UITLEG} />);
    expect(inBeeld).toHaveBeenCalledTimes(1);
    rerender(<FoutMelding fout={{ ...een, regel: 4 }} uitleg={UITLEG} />);
    expect(inBeeld).toHaveBeenCalledTimes(2);
  });

  it('geeft zijn element door aan een veld dat de hoogte meet', () => {
    const vak = { current: null as HTMLDivElement | null };
    const fout = { tekst: 'NameError: a', soort: 'NameError', regel: 1 };
    const { container } = render(<FoutMelding fout={fout} uitleg={UITLEG} vakRef={vak} />);
    expect(vak.current).toBe(container.querySelector('[data-fout-melding]'));
  });

  // Uit de review van de eerste versie (play). Schuift de melding in beeld,
  // dan komt hij onder de navbar en de rij tabbladen uit; en een fout met een
  // hele lijst in zijn tekst maakt hem niet hoger dan twee regels.
  it('de opmaak houdt hem onder de vaste balken en hooguit twee regels hoog', () => {
    const opmaak = readFileSync(
      join(process.cwd(), 'packages/shared/components/FoutMelding/styles.module.css'),
      'utf8',
    );
    expect(opmaak).toMatch(
      /\.melding \{[^}]*scroll-margin-top: calc\(var\(--ifm-navbar-height\) \+ 6\.5rem\);/,
    );
    expect(opmaak).toMatch(/\.kop \{[^}]*-webkit-line-clamp: 2;/);
  });
});
