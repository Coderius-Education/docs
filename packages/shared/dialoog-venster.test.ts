// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { bevestig, meld, vraag } from './dialoog';

// Het venster zelf, zoals een leerling het gebruikt. Dat elke site het ook
// gebruikt, staat in dialoog.test.ts.

beforeAll(() => {
  // jsdom kent showModal en close niet.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

const venster = () => document.querySelector('dialog') as HTMLDialogElement;
const knop = (naam: string) =>
  Array.from(venster().querySelectorAll('button')).find(
    (b) => b.textContent === naam,
  ) as HTMLElement;
/** Wat de belofte van het venster gaf, of 'open' zolang er geen antwoord is. */
const stand = async (antwoord: Promise<unknown>) =>
  Promise.race([antwoord, new Promise((r) => setTimeout(() => r('open'), 0))]);

afterEach(() => {
  for (const d of Array.from(document.querySelectorAll('dialog'))) d.remove();
});

describe('een vraag', () => {
  it('ja, nee, Escape en een klik ernaast', async () => {
    const stel = () => bevestig('Weg ermee?', { bevestigLabel: 'Verwijderen' });
    const ja = stel();
    fireEvent.click(knop('Verwijderen'), { detail: 1 });
    expect(await ja).toBe(true);
    const nee = stel();
    fireEvent.click(knop('Annuleren'), { detail: 1 });
    expect(await nee).toBe(false);
    const weg = stel();
    fireEvent(venster(), new Event('cancel', { cancelable: true }));
    expect(await weg).toBe(false);
    const ernaast = stel();
    fireEvent.mouseDown(venster(), { detail: 1 });
    expect(await ernaast).toBe(false);
    expect(venster()).toBeNull();
  });

  it('met Enter gaat het ook: dat is een klik zonder teller', async () => {
    const ja = bevestig('Weg ermee?');
    fireEvent.click(knop('OK'), { detail: 0 });
    expect(await ja).toBe(true);
  });

  it('de tweede klik van een dubbelklik geeft geen antwoord', async () => {
    // Een dubbelklik op een kaart in de Online Editor opende de vraag "Hoe heet
    // je project?" en sloot hem meteen weer, net als op een bestand in de editor
    // van robotica. Stond de bevestigknop onder de muis, dan was het antwoord ja.
    const antwoord = bevestig('Weg ermee?', { bevestigLabel: 'Verwijderen', gevaarlijk: true });
    fireEvent.mouseDown(venster(), { detail: 2 });
    expect(await stand(antwoord)).toBe('open');
    for (const naam of ['Verwijderen', 'Annuleren']) {
      fireEvent.click(knop(naam), { detail: 2 });
      expect(await stand(antwoord), naam).toBe('open');
    }
    // Daarna werkt het venster gewoon.
    fireEvent.click(knop('Verwijderen'), { detail: 1 });
    expect(await antwoord).toBe(true);
  });
});

describe('een melding en een invoerveld', () => {
  it('een melding blijft staan na een dubbelklik, en gaat weg met een klik ernaast', async () => {
    const gezien = meld('Dit bestand kan niet weg.').then(() => 'gezien');
    fireEvent.mouseDown(venster(), { detail: 2 });
    expect(await stand(gezien)).toBe('open');
    fireEvent.mouseDown(venster(), { detail: 1 });
    expect(await gezien).toBe('gezien');
  });

  it('een naam die niet deugt, houdt het venster open met de reden eronder', async () => {
    const naam = vraag('Naam:', { valideer: (w) => (w ? null : 'Geef een naam.') });
    fireEvent.click(knop('OK'), { detail: 1 });
    expect(venster().textContent).toContain('Geef een naam.');
    const veld = venster().querySelector('input') as HTMLInputElement;
    fireEvent.input(veld, { target: { value: '  robot ' } });
    expect(veld.hasAttribute('aria-invalid')).toBe(false);
    fireEvent.click(knop('OK'), { detail: 1 });
    expect(await naam).toBe('robot');
  });
});
