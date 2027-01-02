import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DoelContext,
  type Hulp,
  HulpContext,
  PaneelContext,
} from '@coderius/shared/components/LesTabs/paneel';
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EDITOR_VAN_VELD } from '../../../shared/meet-selectie.js';
import type { Opname } from '../PyodideProvider';
import { setPyodideLoader } from '../PyodideProvider';
import { type Nep, nepPyodide } from '../nep-pyodide';
import CodeExercise from './index';

// De speeltuin van de python-cursus: 654 keer gebruikt, en tot nu toe zonder
// één test van de component zelf. Wat Python doet, testen de node-tests met de
// echte Pyodide (PyodideProvider.node.test.ts); hier gaat het om wat de
// leerling ziet en kan aanklikken: welke knoppen aan staan, wat er in de
// uitvoer komt, wat Reset en Stap voor stap doen, en wat er gebeurt als Python
// niet laadt. Daarvoor is een nagemaakte Pyodide genoeg, en sneller.

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => React.ReactNode }) => <>{children()}</>,
}));

// De opslag van het veld: één Map in plaats van de IndexedDB van de browser.
const kast = vi.hoisted(() => new Map<string, unknown>());
vi.mock('./opslag', async () => {
  const { maakOpslag } = await import('@coderius/shared/oefenveld/opslag');
  const opslag = maakOpslag<{ code: string }>({
    site: 'python',
    naam: 'oefenvelden',
    delen: ['code'],
    kast: {
      get: async (sleutel) => kast.get(sleutel),
      set: async (sleutel, waarde) => {
        kast.set(sleutel, waarde);
      },
      del: async (sleutel) => {
        kast.delete(sleutel);
      },
    },
    lade: null,
  });
  return { opslagVoor: () => opslag };
});

// Het venster van Reset: `zeker` is wat de leerling antwoordt.
const dialoog = vi.hoisted(() => ({ zeker: true, vragen: [] as string[] }));
vi.mock('@coderius/shared/dialoog', () => ({
  bevestig: async (tekst: string) => {
    dialoog.vragen.push(tekst);
    return dialoog.zeker;
  },
}));

const knop = (naam: string | RegExp) =>
  screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const editor = () => screen.getByRole('textbox') as HTMLTextAreaElement;

let nep: Nep;

beforeEach(() => {
  nep = nepPyodide();
  setPyodideLoader(async () => nep.pyodide);
  kast.clear();
  dialoog.zeker = true;
  dialoog.vragen = [];
});

afterEach(() => {
  cleanup();
  setPyodideLoader(null);
});

async function wachtTotGeladen() {
  await waitFor(() => expect(knop(/Uitvoeren/).disabled).toBe(false));
}

describe('CodeExercise', () => {
  it('toont de begincode, en Uitvoeren staat uit tot Python geladen is', async () => {
    render(<CodeExercise>{'print("hoi")'}</CodeExercise>);
    expect(editor().value).toBe('print("hoi")');
    expect(knop('Laden...').disabled).toBe(true);
    expect(knop('Stap voor stap').disabled).toBe(true);
    screen.getByText('Python wordt geladen...');
    await wachtTotGeladen();
    expect(knop('Stap voor stap').disabled).toBe(false);
    expect(screen.queryByText('Python wordt geladen...')).toBeNull();
  });

  it('draait de code van de leerling en toont de uitvoer', async () => {
    render(<CodeExercise>{'print("hoi")'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print("dag")' } });
    nep.volgende = { stdout: 'dag\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await screen.findByText('dag');
    expect(nep.runs).toEqual(['print("dag")']);
  });

  it('zet de knoppen uit zolang een run bezig is, en een tweede klik doet niets', async () => {
    render(<CodeExercise>{'x = 1'}</CodeExercise>);
    await wachtTotGeladen();
    let klaar = () => {};
    nep.volgende = {
      wacht: new Promise<void>((r) => {
        klaar = r;
      }),
    };
    fireEvent.click(knop(/Uitvoeren/));
    expect(
      ((await screen.findByRole('button', { name: 'Bezig...' })) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(knop('Stap voor stap').disabled).toBe(true);
    fireEvent.click(knop('Bezig...'));
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true });
    await act(async () => klaar());
    await wachtTotGeladen();
    expect(nep.runs).toHaveLength(1);
  });

  it('toont een Python-fout met het regelnummer van de leerling', async () => {
    render(<CodeExercise>{'print(x)'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = {
      stderr:
        'Traceback (most recent call last):\n  File "<exec>", line 1, in <module>\nNameError: name \'x\' is not defined',
    };
    fireEvent.click(knop(/Uitvoeren/));
    await screen.findByText(/Fout op regel 1/);
    screen.getByText(/NameError: name 'x' is not defined/);
  });

  it('in een les-tabblad staat er al een vak voor de uitvoer voordat er iets gedraaid is', async () => {
    // In een tabblad moet het paneel op het scherm passen. De uitvoer staat
    // daar naast de code; kwam hij er pas na Uitvoeren onder, dan schoof de
    // knop Volgende van het scherm op het moment dat de leerling klikte.
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <CodeExercise>{'print(1)'}</CodeExercise>
      </PaneelContext.Provider>,
    );
    await wachtTotGeladen();
    screen.getByText(/De uitvoer verschijnt hier/);
    nep.volgende = { stdout: '1\n' };
    fireEvent.click(knop(/Uitvoeren/));
    // De melding maakt plaats voor de uitvoer, in hetzelfde vak.
    await waitFor(() => expect(screen.queryByText(/De uitvoer verschijnt hier/)).toBeNull());
    const uitvoer = Array.from(container.querySelectorAll('pre')).filter(
      (pre) => pre.textContent === '1\n',
    );
    expect(uitvoer).toHaveLength(1);
  });

  it('in een les-tabblad staat dat vak er ook al terwijl Python laadt', async () => {
    // Tijdens het laden stond er alleen de regel "Python wordt geladen...",
    // en die was lager dan het vak dat erna kwam: op een telefoon versprong
    // het veld 35 pixels op het moment dat Python er was, en de meting van
    // de schermen hing af van hoe ver het laden was (45 van de 2181 metingen
    // van python verschilden tussen twee runs). De zin van straks houdt nu
    // zijn plek, met de melding in hetzelfde vak. Dat de hoogte echt gelijk
    // blijft, ziet alleen een browser: de rooktest van de speeltuin meet het.
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <CodeExercise site="python">{'print(1)'}</CodeExercise>
      </PaneelContext.Provider>,
    );
    const vak = () => container.querySelector('p');
    const tijdens = screen.getByText(/De uitvoer verschijnt hier/);
    expect(tijdens.getAttribute('aria-hidden')).toBe('true');
    expect(tijdens.parentElement).toBe(screen.getByText('Python wordt geladen...').parentElement);
    const tekstTijdens = vak()?.textContent?.replace('Python wordt geladen...', '');
    await wachtTotGeladen();
    expect(screen.queryByText('Python wordt geladen...')).toBeNull();
    expect(screen.getByText(/De uitvoer verschijnt hier/).getAttribute('aria-hidden')).toBe(
      'false',
    );
    // Verder staat er tijdens en na het laden hetzelfde in het vak.
    expect(vak()?.textContent).toBe(tekstTijdens);
  });

  it('het doel van de opdracht staat in het vak van de uitvoer, en blijft staan na Uitvoeren', async () => {
    // De verwachte uitvoer stond boven het veld en duwde het van het scherm.
    // In het vak staat hij onder wat de leerling zelf krijgt: zo vergelijkt
    // hij de twee zonder te scrollen (LesVeld zet het doel om het veld).
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <DoelContext.Provider value={<p>Verwachte uitvoer: 12</p>}>
          <CodeExercise>{'print(1)'}</CodeExercise>
        </DoelContext.Provider>
      </PaneelContext.Provider>,
    );
    await wachtTotGeladen();
    // Het doel staat er twee keer: boven de code voor een smal scherm (daar
    // stond het anders onder een startcode van dertig regels), en in het vak
    // van de uitvoer voor een breed scherm. De opmaak toont er één.
    const [boven, doel] = screen.getAllByText('Verwachte uitvoer: 12');
    expect(boven.compareDocumentPosition(editor()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(boven.parentElement?.className).not.toBe(doel.parentElement?.className);
    // In het vak: eerst de melding, dan het doel.
    const melding = screen.getByText(/De uitvoer verschijnt hier/);
    expect(melding.compareDocumentPosition(doel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    nep.volgende = { stdout: '1\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(screen.queryByText(/De uitvoer verschijnt hier/)).toBeNull());
    const uitvoer = Array.from(container.querySelectorAll('pre')).find(
      (pre) => pre.textContent === '1\n',
    ) as HTMLElement;
    expect(
      uitvoer.compareDocumentPosition(screen.getAllByText('Verwachte uitvoer: 12')[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('buiten een tabblad staat er geen leeg vak onder de code', async () => {
    render(<CodeExercise>{'print(1)'}</CodeExercise>);
    await wachtTotGeladen();
    expect(screen.queryByText(/De uitvoer verschijnt hier/)).toBeNull();
  });

  it('Ctrl+Enter draait de code, net als de knop', async () => {
    render(<CodeExercise>{'print(1)'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = { stdout: '1\n' };
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(nep.runs).toEqual(['print(1)']));
  });

  it('een turtle-tekening komt onder de code in beeld', async () => {
    const { container } = render(<CodeExercise>{'import turtle'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = {
      tekening: {
        direct: true,
        gebeurtenissen: [
          { t: 'nieuw', id: 0, vorm: 'classic', zichtbaar: true },
          { t: 'ga', id: 0, x: 100, y: 0, pen: true, kleur: 'black', dikte: 1 },
        ],
      },
    };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() =>
      expect(container.querySelector('svg line, svg path, svg polyline')).not.toBeNull(),
    );
  });

  it('Reset zet de begincode terug', async () => {
    render(<CodeExercise>{'print("begin")'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'iets anders' } });
    fireEvent.click(knop('Reset'));
    expect(editor().value).toBe('print("begin")');
  });

  it('Stap voor stap toont de opname, en Sluiten haalt hem weg', async () => {
    render(<CodeExercise>{'x = 1\nprint(x)'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = {
      opname: {
        stappen: [
          {
            regel: 1,
            gebeurtenis: 'line',
            frames: [{ naam: '<module>', variabelen: [] }],
            uitvoerTot: 0,
            tekenTot: null,
          },
          {
            regel: 2,
            gebeurtenis: 'line',
            frames: [{ naam: '<module>', variabelen: [{ naam: 'x', soort: 'int', waarde: '1' }] }],
            uitvoerTot: 0,
            tekenTot: null,
          },
        ],
        uitvoer: '1\n',
        afgekapt: false,
        fout: null,
      } as unknown as Opname,
    };
    fireEvent.click(knop('Stap voor stap'));
    await screen.findByText(/Stap 1 van 2/);
    fireEvent.click(knop('Sluiten'));
    expect(screen.queryByText(/Stap 1 van 2/)).toBeNull();
    expect(nep.runs).toEqual([]);
  });

  it('het lege vak zegt dat het veld je code niet bewaart', async () => {
    // Dat stond alleen in de docentenhandleiding. Wat een leerling nodig
    // heeft om het veld te gebruiken, zegt het veld zelf.
    render(
      <PaneelContext.Provider value={() => {}}>
        <CodeExercise>{'print(1)'}</CodeExercise>
      </PaneelContext.Provider>,
    );
    await wachtTotGeladen();
    screen.getByText(/bewaart je code niet/);
  });

  describe('in een tabblad op een breed scherm', () => {
    // jsdom heeft geen layout: de maten die het veld opvraagt, staan hier vast.
    const echteMaat = HTMLElement.prototype.getBoundingClientRect;
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
      HTMLElement.prototype.getBoundingClientRect = function () {
        const paneel = this.hasAttribute('data-les-tab');
        return {
          width: 900,
          height: paneel ? 500 : 300,
          top: paneel ? 150 : 250,
          bottom: paneel ? 650 : 550,
          left: 0,
          right: 900,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      };
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          disconnect() {}
        },
      );
      vi.stubGlobal('matchMedia', () => ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }));
    });
    afterEach(() => {
      HTMLElement.prototype.getBoundingClientRect = echteMaat;
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    const inTab = (kind: React.ReactNode) => (
      <section data-les-tab="opdracht">
        <PaneelContext.Provider value={() => {}}>{kind}</PaneelContext.Provider>
      </section>
    );

    it('Stap voor stap neemt de plek van de editor en de uitvoer in', async () => {
      // Onder het veld was het scherm tot 1634 pixels te lang, met de code
      // er twee keer. De stapper krijgt de hoogte die de editor had.
      const { container } = render(inTab(<CodeExercise>{'x = 1\nprint(x)'}</CodeExercise>));
      await wachtTotGeladen();
      const veld = container.querySelector('[class*="exercise"]') as HTMLElement;
      expect(veld.className).not.toMatch(/staptInTab/);
      nep.volgende = {
        opname: {
          stappen: [
            {
              regel: 1,
              gebeurtenis: 'line',
              frames: [{ naam: '<module>', variabelen: [] }],
              uitvoerTot: 0,
              tekenTot: null,
            },
          ],
          uitvoer: '',
          afgekapt: false,
          fout: null,
        } as unknown as Opname,
      };
      fireEvent.click(knop('Stap voor stap'));
      await screen.findByText(/Stap 1 van 1/);
      expect(veld.className).toMatch(/staptInTab/);
      const stapper = container.querySelector('[class*="stapper"]') as HTMLElement;
      const hoogte = Number.parseInt(stapper.style.getPropertyValue('--stap-hoogte'), 10);
      expect(hoogte).toBeGreaterThan(0);
      // Niet hoger dan het veld was.
      expect(hoogte).toBeLessThan(
        Number.parseInt(
          veld.querySelector<HTMLElement>('[class*="resultaat"]')?.style.maxHeight ?? '0',
          10,
        ),
      );
      fireEvent.click(knop('Sluiten'));
      expect(veld.className).not.toMatch(/staptInTab/);
    });

    it('met een doelplaatje zijn de eigen tekening en het doel samen niet hoger dan het veld', async () => {
      // Na Uitvoeren schoof het doelplaatje onder de eigen tekening uit
      // beeld: vergelijken kon alleen door te scrollen in het vak.
      const { container } = render(
        inTab(
          <DoelContext.Provider value={<img src="doel.svg" alt="Het doel" />}>
            <CodeExercise>{'import turtle'}</CodeExercise>
          </DoelContext.Provider>,
        ),
      );
      await wachtTotGeladen();
      const vak = container.querySelector('[class*="resultaat"]') as HTMLElement;
      expect(vak.className).not.toMatch(/vergelijk/);
      nep.volgende = {
        tekening: {
          direct: true,
          gebeurtenissen: [
            { t: 'nieuw', id: 0, vorm: 'classic', zichtbaar: true },
            { t: 'ga', id: 0, x: 100, y: 0, pen: true, kleur: 'black', dikte: 1 },
          ],
        },
      };
      fireEvent.click(knop(/Uitvoeren/));
      await waitFor(() => expect(container.querySelector('svg')).not.toBeNull());
      expect(vak.className).toMatch(/vergelijk/);
      // De opmaak rekent met de hoogte van het veld.
      expect(vak.style.getPropertyValue('--veld-hoogte')).toMatch(/^\d+px$/);
    });
  });

  it('laadt Python niet, dan zegt de uitvoer dat, en Uitvoeren probeert het opnieuw', async () => {
    // Eerst stond de knop na een mislukte lading aan en deed hij niets.
    let pogingen = 0;
    setPyodideLoader(async () => {
      pogingen += 1;
      if (pogingen === 1) throw new Error('geen netwerk');
      return nep.pyodide;
    });
    render(<CodeExercise>{'print(1)'}</CodeExercise>);
    await screen.findByText(/Fout bij het laden van Python: Error: geen netwerk/);
    nep.volgende = { stdout: '1\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(nep.runs).toEqual(['print(1)']));
    expect(pogingen).toBe(2);
    expect(screen.queryByText(/Fout bij het laden/)).toBeNull();
  });
});

describe('de verwachte uitvoer in de uitvoerkolom', () => {
  it('breekt af als een regel niet past, net als de uitvoer van de leerling', () => {
    // In een smalle kolom (op Windows nog smaller door de schuifbalk van de
    // pagina) viel het eind van een regel weg: "geslaagd!" in les 5b.3.
    // Alleen in een browser te zien; in jsdom is import.meta.url geen
    // bestandsadres, dus het pad vanuit de root.
    const css = readFileSync('packages/python-runner/src/CodeExercise/styles.module.css', 'utf8');
    expect(css).toMatch(/\.doel pre code\s*\{[^}]*white-space:\s*pre-wrap/);
    expect(css).toMatch(/\.output\s*\{[^}]*white-space:\s*pre-wrap/);
  });
});

describe('de tip en de oplossing in het veld', () => {
  // Issue 212: als uitklapblok onder het veld kreeg een open oplossing alleen
  // de ruimte die het veld overliet, soms twee regels. Nu staan tip en
  // oplossing op de plek van de uitvoer, en blijft de code van de leerling
  // ernaast staan (LesVeld zet de hulp om het veld).
  const hulp: Hulp = {
    tip: <p>Gebruik range.</p>,
    antwoord: <p>Zo kan het.</p>,
    naam: 'oplossing',
    code: 'print("goed")',
  };
  const metHulp = (h: Hulp = hulp) =>
    render(
      <PaneelContext.Provider value={() => {}}>
        <HulpContext.Provider value={h}>
          <CodeExercise>{'# Schrijf hier je code'}</CodeExercise>
        </HulpContext.Provider>
      </PaneelContext.Provider>,
    );
  const ingedrukt = () =>
    screen
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
  /** Of de tekst nu te zien is: geen voorouder is `hidden`. */
  const teZien = (tekst: string | RegExp) => !screen.getByText(tekst).closest('[hidden]');

  it('zonder hulp heeft het veld geen knoppen Tip en Oplossing', async () => {
    render(<CodeExercise>{'print(1)'}</CodeExercise>);
    await wachtTotGeladen();
    expect(screen.queryByRole('button', { name: 'Tip' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Uitvoer' })).toBeNull();
  });

  it('begint bij de uitvoer; tip en oplossing zijn dicht maar staan in de pagina', async () => {
    metHulp();
    await wachtTotGeladen();
    expect(ingedrukt()).toEqual(['Uitvoer']);
    expect(teZien(/De uitvoer verschijnt hier/)).toBe(true);
    expect(teZien('Gebruik range.')).toBe(false);
    expect(teZien('Zo kan het.')).toBe(false);
  });

  it('een klik op Tip of Oplossing toont die, en de code van de leerling blijft staan', async () => {
    metHulp();
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print("eigen")' } });
    fireEvent.click(knop('Tip'));
    expect(ingedrukt()).toEqual(['Tip']);
    expect(teZien('Gebruik range.')).toBe(true);
    expect(teZien(/De uitvoer verschijnt hier/)).toBe(false);
    // De les noemt het antwoord een oplossing: zo heet de knop ook.
    fireEvent.click(knop('Oplossing'));
    expect(ingedrukt()).toEqual(['Oplossing']);
    expect(teZien('Zo kan het.')).toBe(true);
    expect(teZien('Gebruik range.')).toBe(false);
    expect(editor().value).toBe('print("eigen")');
  });

  it('Voer de oplossing uit draait de oplossing, niet de code van de leerling', async () => {
    const { container } = metHulp();
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print("eigen")' } });
    nep.volgende = { stdout: 'eigen\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(container.textContent).toContain('eigen\n'));
    fireEvent.click(knop('Oplossing'));
    nep.volgende = { stdout: 'goed\n' };
    fireEvent.click(knop(/Voer de oplossing uit/));
    await waitFor(() => expect(screen.getByText('goed')).toBeTruthy());
    expect(nep.runs.at(-1)).toContain('print("goed")');
    // De eigen code en de eigen uitvoer staan er nog.
    expect(editor().value).toBe('print("eigen")');
    fireEvent.click(knop('Uitvoer'));
    const vak = container.querySelector('[class*="resultaat"]') as HTMLElement;
    const uitvoer = Array.from(vak.querySelectorAll('pre')).filter(
      (pre) => !pre.closest('[hidden]'),
    );
    expect(uitvoer.map((pre) => pre.textContent)).toEqual(['eigen\n']);
  });

  it('Uitvoeren gaat terug naar de uitvoer', async () => {
    metHulp();
    await wachtTotGeladen();
    fireEvent.click(knop('Tip'));
    nep.volgende = { stdout: '1\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(ingedrukt()).toEqual(['Uitvoer']));
  });

  it('een antwoord zonder code heeft geen knop om het uit te voeren', async () => {
    metHulp({ antwoord: <p>Het is 12.</p>, naam: 'antwoord' });
    await wachtTotGeladen();
    // Zonder tip is er ook geen knop Tip.
    expect(screen.queryByRole('button', { name: 'Tip' })).toBeNull();
    fireEvent.click(knop('Antwoord'));
    expect(teZien('Het is 12.')).toBe(true);
    expect(screen.queryByRole('button', { name: /Voer/ })).toBeNull();
  });
});

describe('een veld waarin de leerling alles zelf schrijft', () => {
  // Het begon met "# Schrijf hier je code", en die regel moest eerst weg
  // (issue 216).
  it('begint leeg, met het commentaar als aanwijzing', async () => {
    render(<CodeExercise>{'# Schrijf hier je code'}</CodeExercise>);
    await wachtTotGeladen();
    expect(editor().value).toBe('');
    expect(editor().placeholder).toBe('Schrijf hier je code');
  });

  it('Reset gaat terug naar het lege veld', async () => {
    render(<CodeExercise>{'# Plak hier je programma uit stap 1'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print(1)' } });
    fireEvent.click(knop('Reset'));
    expect(editor().value).toBe('');
    expect(editor().placeholder).toBe('Plak hier je programma uit stap 1');
  });

  it('commentaar tussen code blijft staan', async () => {
    const start = 'dieren = ["kat"]\n# Schrijf hier je loop';
    render(<CodeExercise>{start}</CodeExercise>);
    await wachtTotGeladen();
    expect(editor().value).toBe(start);
  });
});

describe('het veld bewaart de code van de leerling', () => {
  // Eerst was het werk weg bij herladen en bij de volgende les (issue 216).
  // De opslag zelf, ook bij herladen binnen een halve seconde, test
  // packages/shared/oefenveld; hier wat het veld ermee doet.
  const inTab = (kind: React.ReactNode) =>
    render(<PaneelContext.Provider value={() => {}}>{kind}</PaneelContext.Provider>);
  const label = (container: HTMLElement) =>
    container.querySelector('[class*="label"]')?.textContent;

  it('typen, de pagina verlaten en terugkomen: de code staat er weer', async () => {
    const eerste = render(<CodeExercise site="python">{'# Schrijf hier je code'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print("van mij")' } });
    eerste.unmount();
    await act(async () => {});
    expect(kast.size).toBe(1);

    const { container } = render(
      <CodeExercise site="python">{'# Schrijf hier je code'}</CodeExercise>,
    );
    await wachtTotGeladen();
    await waitFor(() => expect(editor().value).toBe('print("van mij")'));
    expect(label(container)).toBe('Bewaard');
  });

  it('elk veld met dezelfde startcode heeft zijn eigen code', async () => {
    const twee = () =>
      render(
        <>
          <CodeExercise site="python">{'# Schrijf hier je code'}</CodeExercise>
          <CodeExercise site="python">{'# Schrijf hier je code'}</CodeExercise>
        </>,
      );
    const eerst = twee();
    await waitFor(() =>
      expect(screen.getAllByRole('textbox')[1]).toHaveProperty('disabled', false),
    );
    fireEvent.change(screen.getAllByRole('textbox')[1], { target: { value: 'tweede' } });
    eerst.unmount();
    await act(async () => {});

    twee();
    await waitFor(() =>
      expect(screen.getAllByRole('textbox').map((t) => (t as HTMLTextAreaElement).value)).toEqual([
        '',
        'tweede',
      ]),
    );
  });

  it('Reset vraagt het eerst, en wist dan ook wat bewaard is', async () => {
    const eerste = render(<CodeExercise site="python">{'print("begin")'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print("eigen")' } });

    dialoog.zeker = false;
    fireEvent.click(knop('Reset'));
    await act(async () => {});
    expect(dialoog.vragen).toHaveLength(1);
    expect(editor().value).toBe('print("eigen")');

    dialoog.zeker = true;
    fireEvent.click(knop('Reset'));
    await waitFor(() => expect(editor().value).toBe('print("begin")'));
    eerste.unmount();
    await act(async () => {});
    expect(kast.size).toBe(0);
  });

  it('Reset op ongewijzigde code vraagt niets', async () => {
    render(<CodeExercise site="python">{'print("begin")'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.click(knop('Reset'));
    await act(async () => {});
    expect(dialoog.vragen).toEqual([]);
  });

  it('het meetscript ziet dat het veld klaar is', async () => {
    // Het veld draagt `data-zaad`, net als het web-veld, en het meetscript
    // wacht bij zo'n veld op zijn editor (EDITOR_VAN_VELD). Kent het script
    // de editor van dit veld niet, dan wacht het bij elk scherm tien
    // seconden: de meting van python duurde zo drie keer een kwartier.
    const { container } = render(<CodeExercise site="python">{'x = 1'}</CodeExercise>);
    await wachtTotGeladen();
    const veld = container.querySelector('[data-zaad]');
    expect(veld).not.toBeNull();
    expect(veld?.querySelector(EDITOR_VAN_VELD)).not.toBeNull();
  });

  it('het veld zegt zelf of het bewaart', async () => {
    const met = inTab(<CodeExercise site="python">{'x = 1'}</CodeExercise>);
    await wachtTotGeladen();
    expect(met.container.textContent).toContain('Je code blijft bewaard in deze browser.');
    met.unmount();

    const zonder = inTab(<CodeExercise>{'x = 1'}</CodeExercise>);
    await wachtTotGeladen();
    expect(zonder.container.textContent).toContain('Dit veld bewaart je code niet');
  });
});

// De opdrachtgever, na de speeltuin van play: bouw dit ook voor de
// python-cursus. Bij een fout staat er midden boven het veld een melding met
// de regel, de fout en links naar de uitleg van de cursus. De fout stond al
// in de uitvoer, tussen wat het programma printte.
describe('de melding boven het veld bij een fout', () => {
  const UITLEG = {
    soorten: { NameError: '/hulp#nameerror' },
    lezen: { to: '/hulp#hoe-los-je-zelf-een-fout-op', label: 'Zo los je zelf een fout op' },
    anders: { to: '/hulp#foutmeldingen', label: 'Fouten die vaak voorkomen' },
  };
  const FOUT = [
    'Traceback (most recent call last):',
    '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async',
    '  File "<exec>", line 2, in <module>',
    "NameError: name 'naam' is not defined",
    '',
  ].join('\n');
  const melding = () => document.querySelector('[data-fout-melding]') as HTMLElement | null;

  it('zegt de regel en de fout, met links naar de uitleg', async () => {
    render(<CodeExercise foutUitleg={UITLEG}>{'x = 1\nprint(naam)'}</CodeExercise>);
    await wachtTotGeladen();
    expect(melding()).toBeNull();
    nep.volgende = { stderr: FOUT };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(melding()).not.toBeNull());
    expect(melding()?.textContent).toContain(
      "Fout op regel 2: NameError: name 'naam' is not defined",
    );
    expect(
      Array.from(melding()?.querySelectorAll('a') ?? []).map((a) => [
        a.textContent,
        a.getAttribute('href'),
        a.getAttribute('target'),
      ]),
    ).toEqual([
      ['Wat betekent NameError?', '/hulp#nameerror', '_blank'],
      ['Zo los je zelf een fout op', '/hulp#hoe-los-je-zelf-een-fout-op', '_blank'],
    ]);
    // Het eerste in het veld: boven de code en de uitvoer.
    expect(melding()?.parentElement?.firstElementChild).toBe(melding());
    // De fout staat ook nog in de uitvoer, waar hij viel, met hetzelfde
    // woord voor de regel (eerst "in regel" boven het veld en "op regel"
    // eronder).
    const uitvoer = Array.from(document.querySelectorAll('pre')).map((p) => p.textContent);
    expect(uitvoer.join('\n---\n')).toContain(
      "Fout op regel 2\nNameError: name 'naam' is not defined",
    );
  });

  it('gaat weg bij een run die lukt', async () => {
    render(<CodeExercise foutUitleg={UITLEG}>{'print(naam)'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = { stderr: FOUT };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(melding()).not.toBeNull());
    nep.volgende = { stdout: 'hoi\n' };
    fireEvent.click(knop(/Uitvoeren/));
    await screen.findByText('hoi');
    expect(melding()).toBeNull();
  });

  // Uit de review van de speeltuin van play: na Reset stond de melding van
  // de vorige run boven de startcode.
  it('gaat weg bij Reset', async () => {
    render(<CodeExercise foutUitleg={UITLEG}>{'print(1)'}</CodeExercise>);
    await wachtTotGeladen();
    fireEvent.change(editor(), { target: { value: 'print(naam)' } });
    nep.volgende = { stderr: FOUT };
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(melding()).not.toBeNull());
    await act(async () => fireEvent.click(knop('Reset')));
    expect(melding()).toBeNull();
  });

  // Uit de review: een programma dat zichzelf stopt, heeft geen fout gemaakt.
  it('sys.exit() geeft geen melding', async () => {
    render(<CodeExercise foutUitleg={UITLEG}>{'import sys\nsys.exit()'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = {
      stderr: [
        'Traceback (most recent call last):',
        '  File "<exec>", line 2, in <module>',
        'SystemExit',
        '',
      ].join('\n'),
    };
    fireEvent.click(knop(/Uitvoeren/));
    await screen.findByText(/SystemExit/);
    expect(melding()).toBeNull();
  });

  it('een cursus die niet zegt waar zijn uitleg staat, heeft geen melding', async () => {
    render(<CodeExercise>{'print(naam)'}</CodeExercise>);
    await wachtTotGeladen();
    nep.volgende = { stderr: FOUT };
    fireEvent.click(knop(/Uitvoeren/));
    await screen.findByText(/Fout op regel 2/);
    expect(melding()).toBeNull();
  });

  // In een tabblad staan de code en de uitvoer naast elkaar in een raster,
  // en de uitvoer houdt de eerste rij vast. Zonder deze regels kwam de
  // melding onder het veld. De hoogte van de melding gaat van de code en de
  // uitvoer af: het veld wordt er niet hoger van dan op het scherm past. In
  // Chromium gemeten op 1280x720 en 1366x768.
  it('staat in een tabblad boven de code en de uitvoer, en gaat van hun hoogte af', () => {
    const css = readFileSync(
      join(process.cwd(), 'packages/python-runner/src/CodeExercise/styles.module.css'),
      'utf8',
    );
    const breed = css.slice(css.indexOf('@media (min-width: 997px)'));
    expect(breed).toMatch(/\.inTab > \.fout \{\s*grid-row: 1;/);
    expect(breed).toMatch(/\.inTab\.metFout > \.resultaat \{\s*grid-row: 2;/);
    const bron = readFileSync(
      join(process.cwd(), 'packages/python-runner/src/CodeExercise/index.tsx'),
      'utf8',
    );
    // Uit de review: op een krap scherm (een veld van 180 tot 230 hoog) kwam
    // de melding boven op de ondergrens van het veld, en was het hoger dan
    // de ruimte die gemeten was. De code en de uitvoer geven daar nu verder
    // mee, en de editor mag onder zijn gewone ondergrens.
    expect(bron).toMatch(/Math\.max\(MIN_ONDER_MELDING, veldHoogte - meldingHoogte\)/);
    expect(bron).toMatch(/const MIN_ONDER_MELDING = 110;/);
    expect(bron).toMatch(/minHeight=\{Math\.min\(MIN_EDITOR, editorMax \?\? MIN_EDITOR\)\}/);
    expect(bron).toMatch(/maxHeight: binnen,/);
  });
});
