// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaneelContext } from './paneel';
import { useKolomMin, useMeldingHoogte, useVeldMaat } from './veldMaat';

// Het meten dat de velden van python, algoritmes en play delen. jsdom heeft geen
// layout: de test zegt zelf hoe groot iets is. Of een veld op het scherm past,
// ziet alleen een browser (scripts/meet-les-tabs.mjs).

const maat = { veldBreed: 900, veldHoog: 300, paneelOnder: 650, melding: 60, kolom: 200 };
const scherm = { breed: true };
type Kijker = { op: Element[]; meld: () => void };
let kijkers: Kijker[] = [];

beforeEach(() => {
  Object.assign(maat, { veldBreed: 900, veldHoog: 300, paneelOnder: 650, melding: 60, kolom: 200 });
  scherm.breed = true;
  kijkers = [];
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      op: Element[] = [];
      constructor(meld: () => void) {
        kijkers.push({ op: this.op, meld });
      }
      observe(el: Element) {
        this.op.push(el);
      }
      disconnect() {
        kijkers = kijkers.filter((k) => k.op !== this.op);
      }
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return scherm.breed;
    },
    addEventListener() {},
    removeEventListener() {},
  }));
  const van = (naam: string) => (el: HTMLElement) => el.dataset[naam] !== undefined;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return van('veld')(this) ? maat.veldBreed : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return van('melding')(this) ? maat.melding : van('kolom')(this) ? maat.kolom : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const veld = van('veld')(this);
    const bottom = veld ? 200 + maat.veldHoog : maat.paneelOnder;
    return { top: veld ? 200 : 100, bottom, width: veld ? maat.veldBreed : 900 } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Veld({ stapt = false, fout = false, hulp = false }) {
  const veldRef = useRef<HTMLDivElement>(null);
  const [meldingRef, meldingHoogte] = useMeldingHoogte(fout);
  const { veldHoogte, veldBreedte } = useVeldMaat(veldRef, { stapt, min: 180 });
  const [kolomRef, kolomMin] = useKolomMin(hulp, veldHoogte, veldBreedte);
  return (
    <div ref={veldRef} data-veld="">
      {fout && <div ref={meldingRef} data-melding="" />}
      <div ref={kolomRef} data-kolom="" />
      <output>{JSON.stringify({ veldHoogte, veldBreedte, meldingHoogte, kolomMin })}</output>
    </div>
  );
}
const inTab = (props = {}) => (
  <section data-les-tab="opdracht">
    <PaneelContext.Provider value={() => {}}>
      <Veld {...props} />
    </PaneelContext.Provider>
  </section>
);
const stand = (bak: HTMLElement) => JSON.parse(bak.querySelector('output')?.textContent ?? '');
/** Alleen wie naar dit element kijkt, hoort dat het van maat veranderde. */
const verandert = (bak: HTMLElement, wat: string) =>
  act(async () => {
    const el = bak.querySelector(wat) as Element;
    for (const k of kijkers.filter((k) => k.op.includes(el))) k.meld();
  });

describe('de maat van een oefenveld in een les-tabblad', () => {
  it('neemt de ruimte die er op het scherm over is', () => {
    const { container } = render(inTab());
    // 720 hoog, 200 erboven, 150 eronder in het paneel, en 12 vrij.
    expect(stand(container)).toMatchObject({ veldHoogte: 358, veldBreedte: 900 });
  });

  it('meet opnieuw als alleen het veld smaller wordt', async () => {
    // De schuifbalk van de pagina of de lessenlijst die laadt: het paneel wordt
    // er niet hoger van. Het veld van python keek alleen naar het paneel, en
    // rekende de kolom met het antwoord dan uit met een te brede maat.
    const { container } = render(inTab());
    maat.veldBreed = 700;
    await verandert(container, '[data-veld]');
    expect(stand(container).veldBreedte).toBe(700);
  });

  it('houdt tijdens Stap voor stap de hoogte die het had', async () => {
    const { container, rerender } = render(inTab());
    rerender(inTab({ stapt: true }));
    maat.paneelOnder = 1200;
    await verandert(container, '[data-les-tab]');
    expect(stand(container).veldHoogte).toBe(358);
  });

  it('heeft geen maat op een smal scherm, in een dicht tabblad en buiten een tabblad', async () => {
    const geen = { veldHoogte: null, veldBreedte: null };
    const { container } = render(inTab());
    scherm.breed = false;
    await verandert(container, '[data-les-tab]');
    expect(stand(container)).toMatchObject(geen);
    scherm.breed = true;
    maat.veldBreed = 0;
    expect(stand(render(inTab()).container)).toMatchObject(geen);
    expect(stand(render(<Veld />).container)).toMatchObject(geen);
  });
});

describe('wat er van de hoogte afgaat of blijft staan', () => {
  it('de melding telt zolang hij er is, ook als hij groeit', async () => {
    const { container, rerender } = render(inTab({ fout: true }));
    expect(stand(container).meldingHoogte).toBe(60);
    maat.melding = 90;
    await verandert(container, '[data-melding]');
    expect(stand(container).meldingHoogte).toBe(90);
    rerender(inTab());
    expect(stand(container).meldingHoogte).toBe(0);
  });

  it('de kolom wordt niet lager bij een korte tip, tot het veld een andere maat krijgt', async () => {
    const { container, rerender } = render(inTab({ hulp: true }));
    expect(stand(container).kolomMin).toBe(200);
    maat.kolom = 80;
    rerender(inTab({ hulp: true }));
    expect(stand(container).kolomMin).toBe(200);
    maat.veldBreed = 700;
    await verandert(container, '[data-veld]');
    expect(stand(container).kolomMin).toBe(80);
  });
});
