// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Keuzelijst, { type KeuzeOptie } from './index';

// De keuzelijst vervangt <select> in de editor, de speeltuin van play en de
// nakijker. De logica staat in logica.test.ts; hier het gedrag met muis en
// toetsenbord, en wat een schermlezer te horen krijgt. Waar de lijst op het
// scherm komt, meet jsdom niet.

const OPTIES: KeuzeOptie[] = [
  { waarde: 'vogel', label: 'Vogel', groep: 'Python met play' },
  { waarde: 'pong', label: 'Pong', groep: 'Python met play' },
  { waarde: 'oud', label: 'Oud project', groep: 'Website', uitgeschakeld: true },
  { waarde: 'menu', label: 'Menukaart', groep: 'Website' },
];

let gekozen: ReturnType<typeof vi.fn<(w: string) => void>>;
beforeEach(() => {
  gekozen = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

function Proef({ opties = OPTIES, begin = 'vogel' as string | null }) {
  const [waarde, setWaarde] = useState(begin);
  return (
    <Keuzelijst
      label="Project"
      waarde={waarde}
      opties={opties}
      onKies={(w) => {
        gekozen(w);
        setWaarde(w);
      }}
    />
  );
}

const knop = () => screen.getByRole('combobox', { name: 'Project' });
const lijst = () => screen.queryByRole('listbox', { hidden: true });
const toets = (key: string) => fireEvent.keyDown(knop(), { key });
/** De optie die aria-activedescendant aanwijst. */
const actief = () =>
  document.getElementById(knop().getAttribute('aria-activedescendant') ?? '')?.textContent;

describe('Keuzelijst met de muis', () => {
  it('opent, kiest, sluit en geeft de focus terug aan de knop', () => {
    render(<Proef />);
    expect(knop().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(knop());
    expect(knop().getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('option', { name: 'Menukaart', hidden: true }));
    expect(gekozen.mock.calls).toEqual([['menu']]);
    expect(lijst()).toBeNull();
    expect(knop().textContent).toBe('Menukaart');
    expect(document.activeElement).toBe(knop());
  });

  it('een uitgeschakelde optie doet niets, en dezelfde nog eens kiezen ook niet', () => {
    render(<Proef />);
    fireEvent.click(knop());
    fireEvent.click(screen.getByRole('option', { name: 'Oud project', hidden: true }));
    expect(lijst()).not.toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'Vogel', hidden: true }));
    expect(lijst()).toBeNull();
    expect(gekozen).not.toHaveBeenCalled();
  });

  it('een klik ergens anders sluit hem', () => {
    render(<Proef />);
    fireEvent.click(knop());
    fireEvent.pointerDown(document.body);
    expect(lijst()).toBeNull();
  });
});

describe('Keuzelijst met het toetsenbord', () => {
  it('pijltjes lopen over de uitgeschakelde optie heen, Enter kiest', () => {
    render(<Proef />);
    toets('ArrowDown');
    expect(actief()).toBe('Vogel');
    toets('ArrowDown');
    toets('ArrowDown');
    expect(actief()).toBe('Menukaart');
    toets('ArrowDown');
    expect(actief()).toBe('Menukaart');
    toets('Home');
    expect(actief()).toBe('Vogel');
    toets('End');
    toets('Enter');
    expect(gekozen.mock.calls).toEqual([['menu']]);
  });

  it('Escape sluit alleen de lijst, niet ook het venster eromheen', () => {
    const buiten = vi.fn();
    render(
      <div onKeyDown={buiten}>
        <Proef />
      </div>,
    );
    fireEvent.click(knop());
    toets('ArrowDown');
    buiten.mockClear();
    toets('Escape');
    expect(lijst()).toBeNull();
    expect(buiten).not.toHaveBeenCalled();
    expect(gekozen).not.toHaveBeenCalled();
    toets('Escape');
    expect(buiten).toHaveBeenCalledOnce();
  });

  it('typen zoekt, open en dicht', () => {
    render(<Proef />);
    toets('m');
    expect(gekozen.mock.calls).toEqual([['menu']]);
    fireEvent.click(knop());
    fireEvent.keyDown(knop(), { key: 'p', ctrlKey: true });
    expect(actief()).toContain('Menukaart');
  });

  it('Tab kiest en sluit, ook als er niets te kiezen valt', () => {
    // Met alleen uitgeschakelde opties bleef de lijst open staan terwijl de
    // focus al ergens anders was.
    render(<Proef />);
    fireEvent.click(knop());
    toets('ArrowDown');
    toets('Tab');
    expect(gekozen.mock.calls).toEqual([['pong']]);
    expect(lijst()).toBeNull();
    cleanup();
    render(<Proef opties={[{ ...OPTIES[2] }]} begin={null} />);
    fireEvent.click(knop());
    expect(lijst()).not.toBeNull();
    toets('Tab');
    expect(lijst()).toBeNull();
  });

  it('de spatiebalk opent hem, en het loslaten klikt niet nog een keer', () => {
    // Firefox klikt een knop bij keyup, ook na preventDefault bij keydown: de
    // lijst ging open en meteen weer dicht.
    render(<Proef />);
    toets(' ');
    expect(lijst()).not.toBeNull();
    const los = createEvent.keyUp(knop(), { key: ' ' });
    fireEvent(knop(), los);
    expect(los.defaultPrevented).toBe(true);
  });
});

describe('Keuzelijst voor een schermlezer', () => {
  it('elke groep heeft een naam, ook een met spaties', () => {
    // De naam stond in het id. aria-labelledby leest "…-groep-Python met play"
    // als drie id's, en de groep had dan geen naam.
    render(<Proef />);
    fireEvent.click(knop());
    for (const naam of ['Python met play', 'Website'])
      expect(screen.getByRole('group', { name: naam, hidden: true })).toBeTruthy();
  });

  it('zegt welke optie gekozen is en welke uit staat', () => {
    render(<Proef />);
    fireEvent.click(knop());
    const staat = (naam: string, wat: string) =>
      screen.getByRole('option', { name: naam, hidden: true }).getAttribute(wat);
    expect(staat('Vogel', 'aria-selected')).toBe('true');
    expect(staat('Pong', 'aria-selected')).toBe('false');
    expect(staat('Oud project', 'aria-disabled')).toBe('true');
  });

  it('zonder keuze staat de plaatshouder op de knop', () => {
    render(<Proef begin={null} />);
    expect(knop().textContent).toBe('Kies…');
  });
});
