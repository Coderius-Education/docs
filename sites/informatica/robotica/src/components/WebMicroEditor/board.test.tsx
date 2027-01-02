// @vitest-environment jsdom
import { EditorView } from '@codemirror/view';
import { storageKey } from '@coderius/shared/opslag';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// De editor met een board eraan, zoals een leerling hem gebruikt: verbinden,
// draaien, bestanden openen en opslaan, de kabel eruit. Het board is
// nagemaakt: een map met bestanden en een lijst van wat het te horen kreeg.
// Het protocol over de kabel testen serial.test.ts en bestanden.test.ts in
// packages/shared/micropython, en een echt board blijft handwerk.

vi.mock('@docusaurus/useBaseUrl', () => ({
  default: (pad: string) => `/robotica${pad}`,
  useBaseUrlUtils: () => ({ withBaseUrl: (pad: string) => `/robotica${pad}` }),
}));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

const board = vi.hoisted(() => ({
  bestanden: new Map<string, string>(),
  /** Wat het board te horen kreeg, op volgorde. */
  log: [] as string[],
  /** Houdt de volgende handeling op de kabel vast, tot de test hem loslaat. */
  wacht: null as Promise<void> | null,
  /** Loopt er al een handeling: de kabel kan er maar een tegelijk aan. */
  lopend: false,
  /** Wat Test direct print, en of het daarna blijft draaien. */
  uitvoer: '',
  clients: [] as { onData?: (t: string) => void; onDisconnect?: () => void }[],
  kiezer: null as Error | null,
}));
const opDeKabel = vi.hoisted(() => async <T,>(wat: string, doe: () => T): Promise<T> => {
  if (board.lopend) throw new Error('board is bezig');
  board.lopend = true;
  board.log.push(wat);
  try {
    await (board.wacht ?? Promise.resolve());
    return doe();
  } finally {
    board.lopend = false;
  }
});

vi.mock('@coderius/shared/micropython/serial', () => ({
  SerialClient: class {
    static isSupported = () => true;
    static bekendePoorten = async () => [];
    status = 'connected';
    portInfo = { usbVendorId: 0x2341 };
    onData?: (t: string) => void;
    onDisconnect?: () => void;
    constructor() {
      board.clients.push(this);
    }
    async connect() {
      if (board.kiezer) throw board.kiezer;
    }
    async disconnect() {
      this.onDisconnect?.();
    }
    async interrupt() {
      board.log.push('stop');
    }
    async softReboot() {
      board.log.push('herstart');
    }
    async typeLine(regel: string) {
      board.log.push(`typ ${regel}`);
    }
    async runCode(code: string, _ms: number, op: (t: string) => void) {
      await opDeKabel(`test ${code}`, () => op(board.uitvoer));
    }
  },
}));
vi.mock('@coderius/shared/micropython/bestanden', () => ({
  BoardFS: class {
    writeFile = (pad: string, inhoud: string | Uint8Array) =>
      opDeKabel(`schrijf ${pad}`, () => {
        board.bestanden.set(
          pad,
          typeof inhoud === 'string' ? inhoud : new TextDecoder().decode(inhoud),
        );
      });
    readFile = (pad: string) =>
      opDeKabel(`lees ${pad}`, () => {
        const tekst = board.bestanden.get(pad);
        if (tekst === undefined) throw new Error(`Lezen van ${pad} mislukt: ENOENT`);
        return new TextEncoder().encode(tekst);
      });
    remove = (pad: string) =>
      opDeKabel(`verwijder ${pad}`, () => {
        for (const p of [...board.bestanden.keys()])
          if (p === pad || p.startsWith(`${pad}/`)) board.bestanden.delete(p);
      });
    listdir = (map: string) =>
      opDeKabel(`map ${map}`, () => {
        const voor = map.endsWith('/') ? map : `${map}/`;
        const namen = new Map<string, boolean>();
        for (const pad of board.bestanden.keys()) {
          if (!pad.startsWith(voor)) continue;
          const [naam, ...rest] = pad.slice(voor.length).split('/');
          namen.set(naam, rest.length > 0);
        }
        return [...namen].map(([name, isDir]) => ({ name, isDir }));
      });
  },
}));

const dialoog = vi.hoisted(() => ({
  zeker: true,
  naam: null as string | null,
  vragen: [] as string[],
  standaard: '' as string | undefined,
  /** Houdt een vraag open, tot de test hem beantwoordt. */
  wacht: null as Promise<void> | null,
}));
vi.mock('@coderius/shared/dialoog', () => ({
  bevestig: async (_tekst: string, opties: { titel: string }) => {
    dialoog.vragen.push(opties.titel);
    const venster = document.body.appendChild(document.createElement('dialog'));
    venster.open = true;
    await dialoog.wacht;
    venster.remove();
    return dialoog.zeker;
  },
  vraag: async (_tekst: string, opties: { standaard?: string }) => {
    dialoog.standaard = opties.standaard;
    return dialoog.naam;
  },
}));

// jsdom rekent geen maten uit; CodeMirror vraagt ze wel.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

const { default: WebMicroEditor } = await import('./index');
const { sessie } = await import('./sessie');

const LES = 'print("les")\n';
beforeEach(async () => {
  Object.assign(board, { log: [], wacht: null, lopend: false, uitvoer: '', clients: [] });
  board.kiezer = null;
  board.bestanden = new Map([
    ['/main.py', 'print("main")\n'],
    ['/meting.py', 'print("meting")\n'],
    ['/foto.bin', 'x'],
    ['/data/log.py', 'x'],
    ['/lib/leaphymicropython/motor.py', '# motor\n'],
  ]);
  Object.assign(dialoog, { zeker: true, naam: null, vragen: [], wacht: null });
  await sessie.verbreek();
  localStorage.clear();
  sessionStorage.clear();
  sessie.wis();
  sessie.zet({ code: LES, loadedCode: LES, currentFile: null, progress: null });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const knop = (naam: string | RegExp) =>
  screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const klik = (el: HTMLElement) => act(async () => void fireEvent.click(el));
const shell = () => document.querySelector('[data-shell]')?.textContent ?? '';
const code = () => sessie.stand.code;
const typ = (tekst: string) =>
  act(async () => {
    const view = EditorView.findFromDOM(document.querySelector('.cm-editor') as HTMLElement);
    view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: tekst } });
  });
const verbind = async () => {
  render(<WebMicroEditor />);
  await klik(knop('Verbind met board'));
};
const bestandenOpBoard = async () => klik(knop('Bestanden op board'));
/** Houdt de kabel vast; geeft terug hoe je hem loslaat. */
const houdVast = () => {
  let los = () => {};
  board.wacht = new Promise((r) => {
    los = r;
  });
  return () =>
    act(async () => {
      board.wacht = null;
      los();
      await new Promise((r) => setTimeout(r, 0));
    });
};

describe('verbinden', () => {
  it('zet de knoppen voor het board aan, en noemt het board', async () => {
    render(<WebMicroEditor />);
    expect(knop(/Run op board/).disabled).toBe(true);
    expect(screen.getByText('Niet verbonden')).toBeTruthy();
    await klik(knop('Verbind met board'));
    expect(knop(/Run op board/).disabled).toBe(false);
    expect(screen.getByText('Verbonden — Arduino')).toBeTruthy();
    expect(shell()).toContain('[verbonden]');
  });

  it('wie de keuze van het board sluit, leest wat hij kan nakijken', async () => {
    board.kiezer = Object.assign(new Error('No port selected by the user.'), {
      name: 'NotFoundError',
    });
    await verbind();
    expect(shell()).toContain('Staat je board niet in de lijst?');
    expect(screen.getByText('Niet verbonden')).toBeTruthy();
  });

  it('de kabel eruit sluit de lijst met bestanden: dat board is er niet meer', async () => {
    await verbind();
    await bestandenOpBoard();
    expect(screen.getByText('meting.py')).toBeTruthy();
    await act(async () => board.clients.at(-1)?.onDisconnect?.());
    expect(shell()).toContain('[verbinding verbroken]');
    expect(screen.queryByText('meting.py')).toBeNull();
    expect(knop('Bestanden op board')).toBeTruthy();
  });
});

describe('Run op board', () => {
  it('schrijft naar main.py, herstart, en telt de code dan als opgeslagen', async () => {
    await verbind();
    await typ('print(1)\n');
    expect(screen.getByTitle('niet-opgeslagen wijzigingen')).toBeTruthy();
    await klik(knop(/Run op board/));
    expect(board.bestanden.get('/main.py')).toBe('print(1)\n');
    expect(board.log).toEqual(['schrijf /main.py', 'herstart']);
    expect(screen.queryByTitle('niet-opgeslagen wijzigingen')).toBeNull();
    expect(sessie.stand.currentFile).toBe('/main.py');
  });

  it('Ctrl+Enter doet hetzelfde, en tijdens een run niets', async () => {
    await verbind();
    const laatLos = houdVast();
    await act(async () => void fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true }));
    expect(screen.getByText('Bezig...')).toBeTruthy();
    await act(async () => void fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true }));
    await laatLos();
    expect(board.log).toEqual(['schrijf /main.py', 'herstart']);
    expect(screen.getByText('Verbonden — Arduino')).toBeTruthy();
  });

  it('vraagt het eerst als er een ander bestand open is', async () => {
    await verbind();
    await bestandenOpBoard();
    await klik(screen.getByText('meting.py'));
    board.log = [];
    dialoog.zeker = false;
    await klik(knop(/Run op board/));
    expect(dialoog.vragen).toEqual(['Naar main.py schrijven?']);
    expect(board.log).toEqual([]);
  });

  it('zolang die vraag openstaat, doen de sneltoetsen niets', async () => {
    // Nog een keer Ctrl+Enter zette dezelfde vraag erbovenop, en dan moest de
    // leerling hem twee keer beantwoorden.
    await verbind();
    await bestandenOpBoard();
    await klik(screen.getByText('meting.py'));
    board.log = [];
    let antwoord = () => {};
    dialoog.wacht = new Promise((r) => {
      antwoord = r;
    });
    const toets = (key: string) =>
      act(async () => void fireEvent.keyDown(window, { key, ctrlKey: true }));
    for (const key of ['Enter', 'Enter', 's']) await toets(key);
    expect(dialoog.vragen).toEqual(['Naar main.py schrijven?']);
    expect(board.log).toEqual([]);
    await act(async () => antwoord());
    await waitFor(() => expect(board.log).toEqual(['schrijf /main.py', 'herstart']));
  });

  it('een fout tijdens het uploaden staat in het Nederlands in de shell', async () => {
    await verbind();
    board.wacht = Promise.reject(new Error('disconnected'));
    await klik(knop(/Run op board/));
    expect(shell()).toContain('De verbinding met het board viel weg.');
    expect(knop(/Run op board/).disabled).toBe(false);
  });
});

describe('Test direct en Stop', () => {
  it('draait de code zonder main.py te veranderen, en Stop werkt zolang hij draait', async () => {
    await verbind();
    await typ('while True: pass\n');
    const laatLos = houdVast();
    await klik(knop('Test direct'));
    expect(board.log).toEqual(['test while True: pass\n']);
    expect(knop(/Run op board/).disabled).toBe(true);
    await klik(knop('Stop'));
    expect(board.log.at(-1)).toBe('stop');
    await laatLos();
    expect(knop(/Run op board/).disabled).toBe(false);
    expect(board.bestanden.get('/main.py')).toBe('print("main")\n');
  });

  it('licht de regel van een fout op in de code', async () => {
    await verbind();
    await typ('a = 1\nprint(x)\n');
    board.uitvoer =
      "Traceback (most recent call last):\n  File \"<stdin>\", line 2, in <module>\nNameError: name 'x' isn't defined\n";
    await klik(knop('Test direct'));
    expect(screen.getByText('NameError op regel 2')).toBeTruthy();
    const regels = Array.from(document.querySelectorAll('.cm-line'));
    expect(regels.map((r) => /foutRegel/.test(r.className))).toEqual([false, true, false]);
  });
});

describe('bestanden op het board', () => {
  it('toont de .py-bestanden en de map lib, en bladert op en neer', async () => {
    await verbind();
    await bestandenOpBoard();
    const namen = () => screen.getAllByTitle(/^Open /).map((k) => k.textContent);
    expect(namen()).toEqual(['main.py', 'meting.py', 'lib']);
    await klik(screen.getByText('lib'));
    expect(namen()).toEqual(['leaphymicropython']);
    await klik(screen.getByText('leaphymicropython'));
    expect(namen()).toEqual(['motor.py']);
    await klik(knop('↑ omhoog'));
    await klik(knop('↑ omhoog'));
    expect(namen()).toEqual(['main.py', 'meting.py', 'lib']);
  });

  it('opent een bestand, en vraagt het eerst als er werk weg zou gaan', async () => {
    await verbind();
    await bestandenOpBoard();
    await typ('mijn werk\n');
    dialoog.zeker = false;
    await klik(screen.getByText('meting.py'));
    expect(code()).toBe('mijn werk\n');
    dialoog.zeker = true;
    await klik(screen.getByText('meting.py'));
    expect(code()).toBe('print("meting")\n');
    expect(sessie.stand.currentFile).toBe('/meting.py');
  });

  it('een dubbelklik opent het bestand een keer', async () => {
    // Zoals op de eigen computer. De tweede klik begon een tweede handeling
    // op dezelfde kabel, en dan stond er een fout in de shell.
    await verbind();
    await bestandenOpBoard();
    const laatLos = houdVast();
    await klik(screen.getByText('meting.py'));
    await klik(screen.getByText('meting.py'));
    await laatLos();
    expect(board.log.filter((r) => r === 'lees /meting.py')).toHaveLength(1);
    expect(shell()).not.toContain('mislukt');
    expect(code()).toBe('print("meting")\n');
  });

  it('terwijl een programma draait, laat de lijst het met rust', async () => {
    await verbind();
    await bestandenOpBoard();
    const laatLos = houdVast();
    await klik(knop('Test direct'));
    await klik(screen.getByText('meting.py'));
    await klik(screen.getByText('lib'));
    await klik(screen.getByTitle('Verwijder meting.py van het board'));
    expect(shell()).not.toContain('mislukt');
    // Het programma draait nog, dus het board is nog bezig.
    expect(knop(/Run op board/).disabled).toBe(true);
    await laatLos();
    expect(knop(/Run op board/).disabled).toBe(false);
    expect(board.bestanden.has('/meting.py')).toBe(true);
  });

  it('Opslaan schrijft het open bestand, Ctrl+S ook', async () => {
    await verbind();
    await bestandenOpBoard();
    await klik(screen.getByText('meting.py'));
    await typ('a = 1\n');
    await klik(knop('Opslaan'));
    expect(board.bestanden.get('/meting.py')).toBe('a = 1\n');
    await typ('a = 2\n');
    await act(async () => void fireEvent.keyDown(window, { key: 's', ctrlKey: true }));
    expect(board.bestanden.get('/meting.py')).toBe('a = 2\n');
    expect(screen.queryByTitle('niet-opgeslagen wijzigingen')).toBeNull();
  });

  it('Opslaan als maakt er een .py van, en zet het in de lijst', async () => {
    await verbind();
    await bestandenOpBoard();
    dialoog.naam = 'robot';
    await klik(knop('Opslaan als...'));
    expect(dialoog.standaard).toBe('/mijn_script.py');
    expect(board.bestanden.get('/robot.py')).toBe(LES);
    expect(screen.getByText('robot.py')).toBeTruthy();
    expect(knop(/Run op board/).disabled).toBe(false);
  });

  it('verwijdert na een ja, en ververst de lijst', async () => {
    await verbind();
    await bestandenOpBoard();
    dialoog.zeker = false;
    await klik(screen.getByTitle('Verwijder meting.py van het board'));
    expect(board.bestanden.has('/meting.py')).toBe(true);
    dialoog.zeker = true;
    await klik(screen.getByTitle('Verwijder meting.py van het board'));
    expect(board.bestanden.has('/meting.py')).toBe(false);
    expect(screen.queryByText('meting.py')).toBeNull();
  });

  it('is het open bestand verwijderd, dan is de code in de editor de enige', async () => {
    // Nieuw gooide hem daarna zonder vraag weg.
    await verbind();
    await bestandenOpBoard();
    await klik(screen.getByText('meting.py'));
    await klik(screen.getByTitle('Verwijder meting.py van het board'));
    expect(screen.getByTitle('niet-opgeslagen wijzigingen')).toBeTruthy();
    dialoog.vragen = [];
    dialoog.zeker = false;
    await klik(knop('Nieuw'));
    expect(dialoog.vragen).toEqual(['Wijzigingen overschrijven?']);
    expect(code()).toBe('print("meting")\n');
  });
});

describe('de regel voor de shell', () => {
  it('stuurt hem naar het board, en haalt met de pijltjes de vorige terug', async () => {
    await verbind();
    const veld = screen.getByLabelText('Regel voor de shell') as HTMLInputElement;
    for (const regel of ['1 + 1', 'help()']) {
      fireEvent.change(veld, { target: { value: regel } });
      await act(async () => void fireEvent.keyDown(veld, { key: 'Enter' }));
    }
    expect(board.log).toEqual(['typ 1 + 1', 'typ help()']);
    const op = (key: string) => {
      fireEvent.keyDown(veld, { key });
      return veld.value;
    };
    expect([op('ArrowUp'), op('ArrowUp'), op('ArrowUp')]).toEqual(['help()', '1 + 1', '1 + 1']);
    expect([op('ArrowDown'), op('ArrowDown')]).toEqual(['help()', '']);
  });

  it('Herstart onderbreekt eerst wat er draait', async () => {
    await verbind();
    await klik(knop('Herstart'));
    await waitFor(() => expect(board.log).toEqual(['stop', 'herstart']));
  });
});

describe('Board instellen', () => {
  const github = (bestanden: string[]) =>
    vi.stubGlobal('fetch', async (adres: string) =>
      adres.includes('api.github.com')
        ? new Response(
            JSON.stringify({
              truncated: false,
              tree: bestanden.map((path) => ({ path, type: 'blob' })),
            }),
          )
        : new Response('# van github\n'),
    );

  it('installeert de library, toont hoe ver hij is, en weet daarna wat erop staat', async () => {
    github(['leaphymicropython/motor.py', 'leaphymicropython/sonar.py', 'README.md']);
    await verbind();
    await klik(knop('Board instellen'));
    const laatLos = houdVast();
    await klik(knop('2. Installeer Leaphy-library'));
    await waitFor(() => expect(screen.getByText(/motor\.py \(0\/2\)/)).toBeTruthy());
    await laatLos();
    await waitFor(() => expect(shell()).toContain('[Leaphy-library geïnstalleerd]'));
    expect(board.bestanden.get('/lib/leaphymicropython/sonar.py')).toBe('# van github\n');
    expect(screen.queryByText(/Bezig met installeren/)).toBeNull();
    await klik(knop('Check library op board'));
    expect(shell()).toContain('[library op board: leaphy-robotics/leaphy-micropython@main');
  });

  it('zonder internet zegt hij dat, en blijft de voortgang niet staan', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await verbind();
    await klik(knop('Board instellen'));
    await klik(knop('2. Installeer Leaphy-library'));
    expect(shell()).toContain('Kon de Leaphy-library niet ophalen van GitHub.');
    expect(screen.queryByText(/Bezig met installeren/)).toBeNull();
  });

  it('een library zonder stempel, en geen library', async () => {
    await verbind();
    await klik(knop('Board instellen'));
    await klik(knop('Check library op board'));
    expect(shell()).toContain('[library aanwezig; herkomst onbekend');
    board.bestanden.delete('/lib/leaphymicropython/motor.py');
    await klik(knop('Check library op board'));
    expect(shell()).toContain('[geen leaphymicropython-library op het board gevonden]');
  });
});

describe('firmware en een andere library', () => {
  it('downloadt de firmware, en legt daarna uit hoe die op het board komt', async () => {
    const adressen: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      adressen.push(this.href);
    });
    render(<WebMicroEditor />);
    await klik(knop('Board instellen'));
    await klik(knop(/^1\. MicroPython-firmware/));
    expect(adressen).toEqual([expect.stringMatching(/micropython\.org\/.*\.uf2$/)]);
    expect(screen.getByText(/twee keer snel achter elkaar/)).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('een andere repo blijft bewaard, en gaat met een klik terug naar standaard', async () => {
    const eerste = render(<WebMicroEditor />);
    await klik(knop('Board instellen'));
    fireEvent.change(screen.getByLabelText('Repo'), { target: { value: 'school/kopie' } });
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'proef' } });
    eerste.unmount();
    render(<WebMicroEditor />);
    await klik(knop('Board instellen'));
    expect((screen.getByLabelText('Repo') as HTMLInputElement).value).toBe('school/kopie');
    await klik(knop('Terug naar standaard'));
    expect((screen.getByLabelText('Repo') as HTMLInputElement).value).toBe(
      'leaphy-robotics/leaphy-micropython',
    );
    expect((screen.getByLabelText('Branch') as HTMLInputElement).value).toBe('main');
  });
});

describe('de plotter', () => {
  it('tekent een lijn per reeks, met de laatste waarde erbij', async () => {
    const teksten: string[] = [];
    const lijnen: string[] = [];
    const ctx = {
      strokeStyle: '',
      fillRect() {},
      beginPath() {},
      moveTo() {},
      lineTo(x: number, y: number) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      },
      stroke() {
        lijnen.push(this.strokeStyle);
      },
      fillText: (t: string) => teksten.push(t),
      measureText: () => ({ width: 20 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    await verbind();
    await klik(knop('Plotter'));
    await waitFor(() => expect(teksten).toEqual(['wachten op getallen in de uitvoer...']));
    teksten.length = 0;
    // Een regel kan in stukken binnenkomen; een reeks kan later beginnen.
    await act(async () => {
      for (const stuk of ['Links: 80', '0\n', 'Links: 900 | Rechts: 50\n'])
        board.clients.at(-1)?.onData?.(stuk);
    });
    await waitFor(() => expect(teksten).toEqual(['900', '50']));
    expect(new Set(lijnen).size).toBe(2);
    vi.restoreAllMocks();
  });
});

describe('de letters en de melding bij een fout', () => {
  it('grotere letters blijven na een herlaad, tot en met 24 pixels', async () => {
    const eerste = render(<WebMicroEditor />);
    for (let i = 0; i < 5; i++) await klik(knop('Grotere letters'));
    expect(knop('Grotere letters').disabled).toBe(true);
    await klik(knop('Kleinere letters'));
    eerste.unmount();
    render(<WebMicroEditor />);
    expect((document.querySelector('[data-shell]') as HTMLElement).style.fontSize).toBe('22px');
  });

  it('een weggeklikte fout blijft weg, tot een volgende run hem weer geeft', async () => {
    const fout =
      "Traceback (most recent call last):\n  File \"<stdin>\", line 1, in <module>\nNameError: name 'x' isn't defined\n";
    board.uitvoer = fout;
    await verbind();
    await klik(knop('Test direct'));
    await klik(
      within(screen.getByText('NameError op regel 1').parentElement as HTMLElement).getByRole(
        'button',
      ),
    );
    expect(screen.queryByText('NameError op regel 1')).toBeNull();
    await klik(knop('Test direct'));
    expect(screen.getByText('NameError op regel 1')).toBeTruthy();
  });

  it('lukt opslaan niet, dan blijft het werk als niet-opgeslagen staan', async () => {
    await verbind();
    await bestandenOpBoard();
    await klik(screen.getByText('meting.py'));
    await typ('a = 1\n');
    board.wacht = Promise.reject(new Error('disconnected'));
    await klik(knop('Opslaan'));
    expect(shell()).toContain('[opslaan mislukt: De verbinding met het board viel weg.');
    expect(screen.getByTitle('niet-opgeslagen wijzigingen')).toBeTruthy();
  });
});

describe('code uit een les', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('vraagt het eerst, en houdt de link als de leerling annuleert', async () => {
    const { maakEditorLink } = await import('./codeLink');
    window.history.replaceState(null, '', maakEditorLink('print("link")\n'));
    dialoog.zeker = false;
    await act(async () => void render(<WebMicroEditor />));
    expect(dialoog.vragen).toEqual(['Code uit de les laden?']);
    expect(code()).toBe(LES);
    expect(window.location.hash).not.toBe('');
    cleanup();
    dialoog.zeker = true;
    await act(async () => void render(<WebMicroEditor />));
    expect(code()).toBe('print("link")\n');
    expect(window.location.hash).toBe('');
  });
});

describe('de kolommen', () => {
  // Op een smal venster (dat van jsdom) begint het palet dicht; de leerling
  // heeft het hier eerder opengezet.
  beforeEach(() =>
    localStorage.setItem(storageKey('robotica', 'webMicroEditor.bouwstenen'), 'open'),
  );

  it('Bouwstenen en Bestanden op board delen de kolom links', async () => {
    await verbind();
    expect(screen.getByText('Kies een voorbeeld')).toBeTruthy();
    await bestandenOpBoard();
    expect(screen.queryByText('Kies een voorbeeld')).toBeNull();
    await klik(knop('Bouwstenen'));
    expect(screen.queryByText('meting.py')).toBeNull();
    expect(screen.getByText('Kies een voorbeeld')).toBeTruthy();
    await klik(knop('Bouwstenen'));
    expect(screen.queryByText('Kies een voorbeeld')).toBeNull();
  });

  it('een voorbeeld staat op de plek van de shell, en een run brengt de shell terug', async () => {
    await verbind();
    const palet = screen.getByText('Kies een voorbeeld').closest('div')
      ?.parentElement as HTMLElement;
    const dicht = within(palet).getAllByRole('button');
    await klik(dicht[1]);
    expect(document.querySelector('[data-shell]')?.closest('[hidden]')).not.toBeNull();
    await act(async () => sessie.schrijf('iets nieuws\n'));
    expect(screen.getByTitle('nieuwe uitvoer')).toBeTruthy();
    await klik(knop(/Run op board/));
    expect(document.querySelector('[data-shell]')?.closest('[hidden]')).toBeNull();
  });
});
