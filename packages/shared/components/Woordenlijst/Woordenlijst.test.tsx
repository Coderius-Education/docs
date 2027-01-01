// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ankers } from '../../nep-docusaurus/useBrokenLinks';
import Woordenlijst from './index';

const adres = vi.hoisted(() => ({ hash: '' }));
vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'));
vi.mock('@docusaurus/router', () => ({ useLocation: () => adres }));
vi.mock('@docusaurus/useGlobalData', () => ({
  usePluginData: () => ({
    begrippen: [
      { id: 'pipe', term: 'pipe', kort: 'Het teken `|`.', les: { titel: '3.1', pad: '/docs/z#p' } },
      { id: 'poort', term: 'poort', kort: 'Het nummer van een programma op een computer.' },
    ],
  }),
}));

beforeEach(() => {
  adres.hash = '';
});
afterEach(cleanup);

const termen = () => Array.from(document.querySelectorAll('dt')).map((dt) => dt.textContent);
const zoek = (waarde: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Zoek een begrip' }), {
    target: { value: waarde },
  });

describe('Woordenlijst', () => {
  it('toont elk begrip met zijn uitleg, en een link als een les het uitlegt', () => {
    render(<Woordenlijst />);
    expect(termen()).toEqual(['pipe', 'poort']);
    expect(document.querySelector('dd code')?.textContent).toBe('|');
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Uitgelegd in 3.1']);
  });

  it('elk begrip is een anker dat de linkcontrole kent', () => {
    render(<Woordenlijst />);
    expect([...ankers].sort()).toEqual(['pipe', 'poort']);
    for (const id of ankers) expect(document.getElementById(id)).not.toBeNull();
  });

  it('zoekt in het woord en in de uitleg', () => {
    render(<Woordenlijst />);
    zoek(' PIP');
    expect(termen()).toEqual(['pipe']);
    zoek('computer');
    expect(termen()).toEqual(['poort']);
    zoek('xyz');
    expect(termen()).toEqual([]);
    expect(screen.getByText('Geen begrip gevonden voor "xyz".')).toBeTruthy();
  });

  it('zet het begrip uit het adres in beeld, en valt niet om op een vreemd adres', () => {
    // decodeURIComponent('50%') gooit, en dan was de hele pagina weg.
    adres.hash = '#50%';
    render(<Woordenlijst />);
    expect(termen()).toHaveLength(2);
    cleanup();
    const gewoon = () => document.getElementById('poort')?.className;
    render(<Woordenlijst />);
    const zonder = gewoon();
    cleanup();
    adres.hash = '#poort';
    render(<Woordenlijst />);
    expect(gewoon()).not.toBe(zonder);
  });
});
