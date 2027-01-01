import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// @vitest-environment jsdom
import {
  HulpContext,
  OpenContext,
  PaneelContext,
} from '@coderius/shared/components/LesTabs/paneel';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// De speeltuin in een les-tabblad. Buiten een tabblad komt het spel op de
// plek van de code: het veld wisselt dan van hoogte, en de code is weg zolang
// het spel draait. In een tabblad staan ze naast elkaar, en stopt het spel
// als zijn scherm dichtgaat: het spelvenster zweeft los boven de pagina
// (SharedRunner) en bleef anders over het volgende scherm heen staan.

type Luisteraars = {
  onError: (melding: string, fataal: boolean) => void;
  onStdout: (tekst: string) => void;
  onStderr: (tekst: string) => void;
};
const gestart: { ownerId: number; code: string; slotEl?: Element; listeners: Luisteraars }[] = [];
const gestopt: number[] = [];

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('../SharedRunner', () => ({
  schedule: () => {},
  requestRun: (run: {
    ownerId: number;
    code: string;
    slotEl?: Element;
    listeners: Luisteraars;
  }) => {
    gestart.push({
      ownerId: run.ownerId,
      code: run.code,
      slotEl: run.slotEl,
      listeners: run.listeners,
    });
    return gestart.length;
  },
  stop: (ownerId: number) => {
    gestopt.push(ownerId);
  },
}));
// De opslag van de velden (packages/shared/oefenveld), hier in het geheugen:
// dezelfde vorm, zonder IndexedDB.
type Werk = { code: string };
const geheugen = new Map<string, Werk>();
vi.mock('./opslag', () => ({
  opslag: {
    zaadVan: (c: Werk) => `zaad-${c.code.length}`,
    gelijk: (a: Werk, b: Werk) => a.code === b.code,
    laad: async (sleutel: string) => geheugen.get(sleutel),
    bewaar: async (sleutel: string, code: Werk, start: Werk) => {
      if (code.code === start.code) geheugen.delete(sleutel);
      else geheugen.set(sleutel, code);
    },
    wis: async (sleutel: string) => {
      geheugen.delete(sleutel);
    },
    zetNood: () => null,
    leesNood: () => undefined,
    wisNood: () => {},
  },
}));
let zeker = true;
vi.mock('@coderius/shared/dialoog', () => ({ bevestig: async () => zeker }));
vi.mock('../CodeRunner/CodeEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="code" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => unknown }) => children(),
}));

const { default: PygbagRunner } = await import('./index');

const CODE = 'import play\n\nplay.new_circle()';

beforeEach(() => {
  gestart.length = 0;
  gestopt.length = 0;
  geheugen.clear();
  zeker = true;
});
afterEach(cleanup);

function InTab({ open = true }: { open?: boolean }) {
  return (
    <PaneelContext.Provider value={() => {}}>
      <OpenContext.Provider value={open}>
        <PygbagRunner code={CODE} height={300} />
      </OpenContext.Provider>
    </PaneelContext.Provider>
  );
}

const knop = (container: HTMLElement, tekst: RegExp) =>
  Array.from(container.querySelectorAll('button')).find((k) => tekst.test(k.textContent ?? '')) as
    | HTMLButtonElement
    | undefined;

describe('buiten een tabblad', () => {
  it('komt het spel op de plek van de code', () => {
    const { container } = render(<PygbagRunner code={CODE} height={300} />);
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(container.querySelector('[data-play-veld]')).toBeNull();

    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    expect(gestart).toHaveLength(1);
    expect(container.querySelector('textarea')).toBeNull();
  });
});

describe('in een tabblad', () => {
  it('staan de code en het vak van het spel er allebei, ook voor de eerste klik', () => {
    const { container } = render(<InTab />);
    expect(container.querySelector('[data-play-veld]')).not.toBeNull();
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(container.querySelector('[data-play-spel]')?.textContent).toMatch(
      /Het spel verschijnt hier/,
    );
  });

  it('blijft de code staan terwijl het spel draait, met wat de leerling typte', () => {
    const { container } = render(<InTab />);
    const code = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(code, { target: { value: `${CODE}\nplay.new_box()` } });
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);

    expect(gestart).toHaveLength(1);
    expect(gestart[0].code).toContain('play.new_box()');
    // Dezelfde editor, niet een nieuwe: anders was de cursor en de
    // geschiedenis van Ctrl+Z weg.
    expect(container.querySelector('textarea')).toBe(code);
    expect(container.querySelector('[data-play-spel]')?.textContent).toBe('');
    expect(knop(container, /Stop/)).toBeDefined();
  });

  it('een tweede klik op de knop begint het spel opnieuw', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    fireEvent.click(knop(container, /Opnieuw spelen/) as HTMLButtonElement);

    expect(gestart).toHaveLength(2);
  });

  it('het spel stopt als het tabblad of de stap dichtgaat', () => {
    const { container, rerender } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    expect(knop(container, /Stop/)).toBeDefined();
    gestopt.length = 0;

    rerender(<InTab open={false} />);
    expect(gestopt).toEqual([gestart[0].ownerId]);
    expect(knop(container, /Stop/)).toBeUndefined();
    expect(knop(container, /Speel in browser/)).toBeDefined();
  });

  it('het spel stopt als de oplossing waar het in staat dichtklapt', () => {
    const { container } = render(
      <details open>
        <summary>Klik hier voor de oplossing.</summary>
        <InTab />
      </details>,
    );
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    gestopt.length = 0;

    const blok = container.querySelector('details') as HTMLDetailsElement;
    act(() => {
      blok.open = false;
      blok.dispatchEvent(new Event('toggle'));
    });
    expect(gestopt).toEqual([gestart[0].ownerId]);
    expect(knop(container, /Stop/)).toBeUndefined();
  });
});

describe('de code van de leerling', () => {
  // De speeltuin bewaarde niets: wie herlaadde of naar de volgende les ging,
  // was zijn werk kwijt. Nu elke opdracht een eigen veld heeft, is dat het
  // werk van een hele les. Of een schrijfactie bij herladen aankomt, ziet
  // alleen een browser (zie de commit); hier staat de aansluiting op de
  // gedeelde opslag vast.
  const geladen = () => act(async () => {});
  const typ = (container: HTMLElement, code: string) =>
    fireEvent.change(container.querySelector('textarea') as HTMLTextAreaElement, {
      target: { value: code },
    });

  it('blijft bewaard, en staat er weer als het veld opnieuw opent', async () => {
    const eerste = render(<InTab />);
    await geladen();
    typ(eerste.container, `${CODE}\nplay.new_box()`);
    // De les verlaten: wat nog in de wacht stond, gaat meteen weg.
    eerste.unmount();
    await geladen();
    expect([...geheugen.values()]).toEqual([{ code: `${CODE}\nplay.new_box()` }]);

    const tweede = render(<InTab />);
    await geladen();
    expect((tweede.container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(
      `${CODE}\nplay.new_box()`,
    );
  });

  it('het veld draagt zijn zaad en zegt dat de code bewaard blijft', async () => {
    // Aan `data-zaad` vindt het veld zijn werk terug, en wacht het meetscript
    // op de editor (EDITOR_VAN_VELD in meet-selectie.js).
    const { container } = render(<InTab />);
    await geladen();
    const veld = container.querySelector('[data-play-veld]') as HTMLElement;
    expect(veld.getAttribute('data-zaad')).toBe(`zaad-${CODE.length}`);
    expect(container.textContent).toContain('Je code blijft bewaard in deze browser.');
  });

  it('Reset staat er alleen als er iets terug te zetten valt, en vraagt het eerst', async () => {
    const { container } = render(<InTab />);
    await geladen();
    expect(knop(container, /^Reset$/)).toBeUndefined();

    typ(container, `${CODE}\nplay.new_box()`);
    zeker = false;
    await act(async () => fireEvent.click(knop(container, /^Reset$/) as HTMLButtonElement));
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toContain('new_box');

    zeker = true;
    await act(async () => fireEvent.click(knop(container, /^Reset$/) as HTMLButtonElement));
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(CODE);
    expect(knop(container, /^Reset$/)).toBeUndefined();
    expect(geheugen.size).toBe(0);
  });
});

describe('als er niets meer draait', () => {
  it('laat het veld na een fatale fout het spelvenster los', () => {
    // Start Pyodide niet, dan draait er niets. De knop Stop ging weg, maar
    // het spelvenster bleef over het vak hangen (het vak staat in een
    // tabblad altijd in de pagina), zonder knop om het weg te krijgen.
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    expect(gestopt).toEqual([]);

    act(() => gestart[0].listeners.onError('Pyodide start niet', true));
    expect(gestopt).toEqual([gestart[0].ownerId]);
    expect(knop(container, /Stop/)).toBeUndefined();
    expect(container.textContent).toContain('Pyodide start niet');
  });

  it('blijft het spel staan na een gewone fout in de code', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    act(() => gestart[0].listeners.onError('NameError', false));
    expect(gestopt).toEqual([]);
    expect(knop(container, /Stop/)).toBeDefined();
  });
});

describe('een foutmelding in de console', () => {
  // De console liet de hele traceback zien: drieëntwintig regels voor een
  // fout in een functie met @play.repeat_forever, in een vak van twee regels.
  // Wat er nu staat, komt uit CodeRunner/foutmelding.js; hier dat het veld
  // hem gebruikt, met de code die draaide.
  const LOG = [
    '\u001b[31;1m2026-12-06 19:19:33,451 - play - CRITICAL - Error in game_loop:',
    'Traceback (most recent call last):',
    '  File "/home/pyodide/play/core/game_loop_wrapper.py", line 26, in applicator',
    '    return await result',
    '  File "<jouw_code>", line 1, in beweeg',
    "NameError: name 'snelheid' is not defined",
    ' (game_loop_wrapper.py:31)\u001b[0m',
  ];

  it('toont de melding in het kort, en de hele melding achter een knop', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    // De melding komt regel voor regel binnen, zoals van Pyodide.
    act(() => {
      for (const regel of LOG) gestart[0].listeners.onStderr(`${regel}\n`);
    });
    const console_ = container.querySelector('[data-console-fout]') as HTMLElement;
    expect(console_).not.toBeNull();
    const tekst = () => (console_.querySelector('[data-fout]') as HTMLElement).textContent;
    expect(tekst()).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 1, in beweeg',
        `    ${gestart[0].code.split('\n')[0].trim()}`,
        "NameError: name 'snelheid' is not defined",
        'Het spel is gestopt door deze fout.',
        '',
      ].join('\n'),
    );

    fireEvent.click(knop(container, /Hele melding/) as HTMLButtonElement);
    expect(tekst()).toContain('game_loop_wrapper.py');
    expect(tekst()).not.toContain('\u001b');
    fireEvent.click(knop(container, /Korte melding/) as HTMLButtonElement);
    expect(tekst()).not.toContain('game_loop_wrapper.py');
  });

  it('gewone uitvoer heeft geen knop en maakt de console niet groter', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    act(() => gestart[0].listeners.onStdout('hoi\n'));
    expect(container.textContent).toContain('hoi');
    expect(container.querySelector('[data-console-fout]')).toBeNull();
    expect(knop(container, /melding/)).toBeUndefined();
  });

  it('een nieuwe run begint met een lege console', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    act(() =>
      gestart[0].listeners.onError('Traceback (most recent call last):\nNameError: x\n', false),
    );
    expect(container.querySelector('[data-console-fout]')).not.toBeNull();
    fireEvent.click(knop(container, /Opnieuw spelen/) as HTMLButtonElement);
    expect(container.querySelector('[data-console-fout]')).toBeNull();
  });

  // De console stond onder het spel, twee regels hoog: de melding stond naast
  // de code waar hij over gaat, en wie naar zijn code keek, zag hem niet. Hij
  // staat nu onder de code. Wat hij bij een fout extra neemt, gaat van de
  // code af: de rij van de code is de enige die meegeeft, dus het veld blijft
  // even hoog. In Chromium gemeten op 1280x720 en 1366x768: het veld is voor
  // en na een fout even hoog, en het spelvenster houdt zijn maat.
  it('de console staat onder de code, niet onder het spel', () => {
    const { container } = render(<InTab />);
    const console_ = container.querySelector('[class*="consolePanel"]') as HTMLElement;
    const werkvlak = container.querySelector('[class*="werkvlak"]') as HTMLElement;
    expect(console_.parentElement).toBe(werkvlak);
    expect(console_.closest('[class*="spelKolom"]')).toBeNull();
    // Na het spel in de bron: op een smal scherm staat hij eronder.
    expect(werkvlak.lastElementChild).toBe(console_);

    const css = readFileSync(
      join(process.cwd(), 'sites/informatica/play/src/components/PygbagRunner/styles.module.css'),
      'utf8',
    );
    const breed = css.slice(css.indexOf('@media (min-width: 997px)'));
    expect(breed).toMatch(
      /\.inTab \.werkvlak \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto auto;/,
    );
    expect(breed).toMatch(/\.spelKolom \{[^}]*grid-column: 2;\s*grid-row: 1 \/ span 3;/);
    expect(breed).toMatch(/\.consoleFout \{[^}]*grid-column: 1;\s*grid-row: 2;/);
    expect(breed).toMatch(/\.inTab \.actions \{[^}]*grid-row: 3;/);
    // Een grens in em, geen procent: in een rij die zijn hoogte van de inhoud
    // krijgt, telt een procent niet, en dan rekt een lange melding het veld op.
    // Ook bij een fout groeit hij niet verder: waar de fout op neerkomt,
    // staat boven het veld.
    const grens = /\.consoleFout \{[^}]*max-height: ([^;]+);/.exec(breed);
    expect(grens?.[1]).toMatch(/^calc\([\d.]+em \+ \d+px\)$/);
  });

  // De opdrachtgever: waarom niet midden boven een melding, alleen als er een
  // fout is, met links naar hoe je de fout begrijpt en oplost. De console
  // vindt een leerling die niet weet dat hij daar moet kijken niet.
  it('bij een fout staat boven het veld de regel, de fout en de uitleg', () => {
    const { container } = render(<InTab />);
    expect(container.querySelector('[data-fout-melding]')).toBeNull();
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    act(() => gestart[0].listeners.onStdout('hoi\n'));
    // Gewone uitvoer geeft geen melding.
    expect(container.querySelector('[data-fout-melding]')).toBeNull();
    act(() => {
      for (const regel of LOG) gestart[0].listeners.onStderr(`${regel}\n`);
    });
    const melding = container.querySelector('[data-fout-melding]') as HTMLElement;
    expect(melding.getAttribute('role')).toBe('alert');
    expect(melding.textContent).toContain(
      "Fout op regel 1: NameError: name 'snelheid' is not defined",
    );
    const links = Array.from(melding.querySelectorAll('a')).map((a) => [
      a.textContent,
      a.getAttribute('href'),
      a.getAttribute('target'),
    ]);
    expect(links).toEqual([
      ['Wat betekent NameError?', '/er_gaat_iets_mis#nameerror', '_blank'],
      ['Zo lees je een foutmelding', '/er_gaat_iets_mis#foutmelding-lezen', '_blank'],
    ]);
    // Boven de code en het spel: het eerste in het veld.
    const veld = container.querySelector('[data-play-veld]') as HTMLElement;
    expect(veld.firstElementChild).toBe(melding);

    // Een nieuwe run haalt hem weg.
    fireEvent.click(knop(container, /Opnieuw spelen/) as HTMLButtonElement);
    expect(container.querySelector('[data-fout-melding]')).toBeNull();
  });

  // Uit de review: na Reset stond de melding van de vorige run boven de
  // startcode, die die regel niet heeft.
  it('Reset haalt de melding en de console van de vorige run weg', async () => {
    const { container } = render(<InTab />);
    const editor = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: 'print(scor)' } });
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    act(() => {
      for (const regel of LOG) gestart[0].listeners.onStderr(`${regel}\n`);
    });
    expect(container.querySelector('[data-fout-melding]')).not.toBeNull();
    zeker = true;
    await act(async () => fireEvent.click(knop(container, /^Reset$/) as HTMLButtonElement));
    expect(container.querySelector('[data-fout-melding]')).toBeNull();
    expect(container.querySelector('[data-console-fout]')).toBeNull();
  });

  // Het veld rekent zijn hoogte uit wat er om het vak van het spel heen
  // staat. De melding gaat op een breed scherm van dat vak af; telde hij ook
  // mee als "eromheen", dan ging hij er twee keer af. In Chromium gemeten op
  // 1280x720 en 1366x768: het veld is voor en na een fout even hoog.
  it('de melding gaat van het vak van het spel af, niet twee keer', () => {
    const bron = readFileSync(
      join(process.cwd(), 'sites/informatica/play/src/components/PygbagRunner/index.jsx'),
      'utf8',
    );
    expect(bron).toContain("const spelVak = kolom.querySelector('[data-play-spel]');");
    expect(bron).toMatch(
      /const rond =\s*veld\.offsetHeight -\s*\(spelVak\?\.offsetHeight \?\? 0\) -\s*\(meldingRef\.current\?\.offsetHeight \?\? 0\);/,
    );
    expect(bron).toMatch(/veldBreedte > 0\s*\? Math\.max\(0, spel - meldingHoogte\)/);
  });

  it('het spelvenster volgt het hele vak van het spel, ook bij een fout', () => {
    const { container } = render(<InTab />);
    fireEvent.click(knop(container, /Speel in browser/) as HTMLButtonElement);
    expect(gestart[0].slotEl).toBe(container.querySelector('[data-play-spel]'));
  });
});

describe('op een smal scherm', () => {
  it('blijft de code staan terwijl het spel draait', () => {
    // De build haalt het codeblok boven een speeltuin weg: de speeltuin toont
    // de code zelf. Onder 997 pixels verborg het veld zijn code zodra het
    // spel liep, en dan stond de code waar de volgende alinea over praat
    // nergens meer. Alleen een browser ziet de opmaak; hier staat vast dat
    // de regel die de code verborg, niet terugkomt. Nagekeken in Chromium op
    // 390 pixels breed: de code staat boven het spel.
    const css = readFileSync(
      join(process.cwd(), 'sites/informatica/play/src/components/PygbagRunner/styles.module.css'),
      'utf8',
    );
    const buitenMedia = css.slice(0, css.indexOf('@media (min-width: 997px)'));
    expect(buitenMedia).not.toMatch(/\.loopt \.codeKolom\s*\{[^}]*display:\s*none/);
    expect(css).not.toMatch(/\.codeKolom\s*\{[^}]*display:\s*none/);
  });
});

describe('een opdracht met een tip en een oplossing', () => {
  // Als uitklapblok onder het veld stond de oplossing met een tweede
  // speeltuin erin: twee velden op één scherm, en dat paste nergens. Nu staan
  // ze in het veld, op de plek van het spel.
  const OPLOSSING = "import play\n\nplay.new_circle(color='red')";
  const hulp = {
    tip: <p>Gebruik color.</p>,
    antwoord: <pre>{OPLOSSING}</pre>,
    naam: 'oplossing',
    code: OPLOSSING,
    tekens: 28,
  };
  const metHulp = () =>
    render(
      <PaneelContext.Provider value={() => {}}>
        <HulpContext.Provider value={hulp}>
          <PygbagRunner code={CODE} height={300} />
        </HulpContext.Provider>
      </PaneelContext.Provider>,
    );
  const vak = (container: HTMLElement, soort: string) =>
    container.querySelector(`[data-les-hulp="${soort}"]`) as HTMLElement;

  it('heeft de knoppen Spel, Tip en Oplossing, met de hulp dicht', () => {
    const { container } = metHulp();
    const knoppen = Array.from(container.querySelectorAll('[data-les-hulp-keuze] button'));
    expect(knoppen.map((k) => k.textContent)).toEqual(['Spel', 'Tip', 'Oplossing']);
    expect(vak(container, 'tip').hidden).toBe(true);
    expect(vak(container, 'antwoord').hidden).toBe(true);
  });

  it('de tip staat op de plek van het spel, en de code van de leerling blijft', () => {
    const { container } = metHulp();
    const code = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.click(knop(container, /^Tip$/) as HTMLButtonElement);

    expect(vak(container, 'tip').hidden).toBe(false);
    expect(vak(container, 'tip').textContent).toBe('Gebruik color.');
    expect(container.querySelector('textarea')).toBe(code);
  });

  it('Speel de oplossing speelt de oplossing, niet de code van de leerling', () => {
    const { container } = metHulp();
    const code = container.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(code, { target: { value: `${CODE}\nplay.new_box()` } });
    fireEvent.click(knop(container, /^Oplossing$/) as HTMLButtonElement);
    fireEvent.click(knop(container, /Speel de oplossing/) as HTMLButtonElement);

    expect(gestart).toHaveLength(1);
    expect(gestart[0].code).toContain("color='red'");
    expect(gestart[0].code).not.toContain('new_box');
    // Het spel staat weer voor, de console zegt wat er draait, en de code
    // van de leerling is niet aangeraakt.
    expect(vak(container, 'antwoord').hidden).toBe(true);
    expect(container.textContent).toContain('Dit is de oplossing van de les, niet jouw code.');
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toContain(
      'play.new_box()',
    );
  });

  it('de knop heet Speel het antwoord waar de les het een antwoord noemt', () => {
    // Er stond "Speel de antwoord": de naam uit de les ging zo de zin in. Het
    // meetscript zoekt de knop op zijn naam en klikte hem daardoor nooit aan.
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <HulpContext.Provider value={{ ...hulp, naam: 'antwoord' }}>
          <PygbagRunner code={CODE} height={300} />
        </HulpContext.Provider>
      </PaneelContext.Provider>,
    );
    fireEvent.click(knop(container, /^Antwoord$/) as HTMLButtonElement);
    expect(knop(container, /Speel het antwoord$/)).toBeDefined();
    expect(knop(container, /Speel de antwoord/)).toBeUndefined();
  });

  it('Speel in browser speelt daarna weer de code van de leerling', () => {
    const { container } = metHulp();
    fireEvent.click(knop(container, /^Oplossing$/) as HTMLButtonElement);
    fireEvent.click(knop(container, /Speel de oplossing/) as HTMLButtonElement);
    fireEvent.click(knop(container, /Opnieuw spelen/) as HTMLButtonElement);

    expect(gestart).toHaveLength(2);
    expect(gestart[1].code).not.toContain("color='red'");
    expect(container.textContent).not.toContain('Dit is de oplossing van de les');
  });
});
