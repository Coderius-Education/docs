// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Antwoordblad from '../Antwoordblad';
import Schrijflijnen from '../Schrijflijnen';
import Handout, { PAGINA } from './index';

// Een hand-out om te printen, met schrijflijnen en een antwoordblad. Hoe het
// op papier staat, meet jsdom niet.

afterEach(cleanup);

const blad = () => document.querySelector('details') as HTMLDetailsElement;
const print = (wat: 'beforeprint' | 'afterprint') => fireEvent(window, new Event(wat));

function Proef({ compact = false }) {
  return (
    <Handout compact={compact}>
      <Schrijflijnen n={3} />
      <Antwoordblad titel="Antwoorden">42</Antwoordblad>
    </Handout>
  );
}

describe('Handout', () => {
  it('de printopmaak geldt zolang de hand-out open staat, niet voor de les erna', () => {
    const { unmount } = render(<Proef compact />);
    expect(Array.from(document.body.classList)).toEqual(['handout-page', 'handout-compact']);
    expect(document.head.textContent).toContain(PAGINA);
    unmount();
    expect(document.body.classList).toHaveLength(0);
    expect(document.head.textContent).not.toContain(PAGINA);
  });

  it('de knop print', () => {
    window.print = vi.fn();
    render(<Proef />);
    fireEvent.click(screen.getByRole('button', { name: 'Print deze hand-out' }));
    expect(window.print).toHaveBeenCalledOnce();
  });
});

describe('Antwoordblad', () => {
  it('staat dicht op het scherm en open op papier', () => {
    render(<Proef />);
    expect(blad().open).toBe(false);
    print('beforeprint');
    expect(blad().open).toBe(true);
    print('afterprint');
    expect(blad().open).toBe(false);
  });

  it('blijft open als de docent hem zelf openzette', () => {
    render(<Proef />);
    blad().open = true;
    print('beforeprint');
    print('afterprint');
    expect(blad().open).toBe(true);
  });

  it('gaat ook weer dicht als de browser beforeprint twee keer stuurt', () => {
    // De tweede keer stond het blad open door de eerste, en bleven de
    // antwoorden daarna in beeld.
    render(<Proef />);
    print('beforeprint');
    print('beforeprint');
    print('afterprint');
    expect(blad().open).toBe(false);
    // Een volgende keer printen begint opnieuw.
    print('beforeprint');
    expect(blad().open).toBe(true);
    print('afterprint');
    expect(blad().open).toBe(false);
  });
});

describe('Schrijflijnen', () => {
  it('geeft zoveel lijnen als gevraagd, en een schermlezer hoort ze niet', () => {
    const { container } = render(<Schrijflijnen n={4} />);
    const lijnen = container.firstElementChild;
    expect(lijnen?.children).toHaveLength(4);
    expect(lijnen?.getAttribute('aria-hidden')).toBe('true');
  });
});
