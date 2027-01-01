// @vitest-environment jsdom
import LesTabs, { LesTab } from '@coderius/shared/components/LesTabs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LinuxTerminal from './index';

// De oefenterminal zoals een leerling hem gebruikt: de echte xterm met de
// echte simulator erachter, en de toetsen die een leerling indrukt. Alleen
// het tekenen ontbreekt, want jsdom heeft geen canvas: `open` zet de
// textarea neer waar xterm anders zijn toetsen uit leest, en het scherm
// lezen we uit de buffer. De regels van de simulator staan in
// commands.test.ts en opdrachten.test.ts, en wat alleen een browser ziet
// (de focus, de maten, kopiëren) in scripts/rooktest-linux.mjs.

interface NepTerm {
  buffer: {
    active: { length: number; getLine(i: number): { translateToString(t: boolean): string } };
  };
  input(data: string): void;
  write(data: string, klaar?: () => void): void;
  cols: number;
}
const xterm = vi.hoisted(() => ({
  termen: [] as unknown[],
  weg: 0,
  past: 0,
}));

vi.mock('@xterm/xterm', async () => {
  const echt = await vi.importActual<typeof import('@xterm/xterm')>('@xterm/xterm');
  class Terminal extends echt.Terminal {
    constructor(opties: object) {
      super(opties);
      xterm.termen.push(this);
    }
    override open(vak: HTMLElement) {
      vak.appendChild(document.createElement('textarea'));
    }
    override dispose() {
      xterm.weg++;
      super.dispose();
    }
  }
  return { ...echt, Terminal };
});
vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    activate() {}
    dispose() {}
    fit() {
      xterm.past++;
    }
  },
}));
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => React.ReactNode }) => <>{children()}</>,
}));
vi.mock('@docusaurus/router', () => ({
  useLocation: () => ({ pathname: '/les', hash: '', search: '' }),
}));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

/** De maat van elk element: 0 als het in een dicht tabblad staat. */
const meters = new Set<() => void>();
beforeEach(() => {
  Object.assign(xterm, { termen: [], weg: 0, past: 0 });
  meters.clear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private meet: () => void) {
        meters.add(meet);
      }
      observe() {}
      disconnect() {
        meters.delete(this.meet);
      }
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.closest('[hidden]') ? 0 : 600;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const term = (i = -1) => xterm.termen.at(i) as NepTerm;
/** Wacht tot xterm verwerkt heeft wat er geschreven is, ook de regels die daarop volgen. */
const verwerkt = async (t = term()) => {
  for (let i = 0; i < 3; i++) await new Promise<void>((r) => t.write('', r));
};
const scherm = (t = term()) => {
  const b = t.buffer.active;
  return Array.from({ length: b.length }, (_, i) =>
    b.getLine(i).translateToString(true).trimEnd(),
  ).filter(Boolean);
};
const typ = async (tekst: string, t = term()) => {
  await act(async () => {
    t.input(tekst);
    await verwerkt(t);
  });
};
const open = async (props: { opdracht?: string } = {}) => {
  render(<LinuxTerminal {...props} />);
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Opnieuw beginnen' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
  await verwerkt();
};
const PROMPT = 'student@oefenpc:~$';

describe('typen in de oefenterminal', () => {
  it('begint met een welkom en een prompt, en antwoordt op een commando', async () => {
    await open();
    expect(scherm()).toEqual([
      '  Oefenterminal',
      "  Typ help voor een lijst met commando's.",
      PROMPT,
    ]);
    await typ('whoami\r');
    expect(scherm().slice(-3)).toEqual([`${PROMPT} whoami`, 'student', PROMPT]);
  });

  it('verbetert een tikfout midden in de regel, en haalt een vorige regel terug', async () => {
    await open();
    await typ('ehco hoi');
    // Drie keer terug tot na de h, die weg, en na de c weer erbij.
    await typ('\x1b[H');
    await typ('\x1b[C');
    await typ('\x1b[C');
    await typ('\x7f');
    await typ('\x1b[C');
    await typ('h');
    expect(scherm().at(-1)).toBe(`${PROMPT} echo hoi`);
    await typ('\r');
    expect(scherm().at(-2)).toBe('hoi');
    await typ('\x1b[A');
    expect(scherm().at(-1)).toBe(`${PROMPT} echo hoi`);
  });

  it('voert elke geplakte regel uit, en breekt een regel af met Ctrl+C', async () => {
    await open();
    await typ('echo een\r\necho twee\r\n');
    expect(scherm().slice(-5)).toEqual([
      `${PROMPT} echo een`,
      'een',
      `${PROMPT} echo twee`,
      'twee',
      PROMPT,
    ]);
    await typ('rm alles\x03');
    expect(scherm().slice(-2)).toEqual([`${PROMPT} rm alles^C`, PROMPT]);
  });

  it('een tweede Tab toont wat er past, met de regel er weer onder', async () => {
    await open();
    await typ('c\t\t');
    expect(scherm().at(-1)).toBe(`${PROMPT} c`);
    expect(scherm().at(-2)?.split(/\s+/)).toEqual(['cat', 'cd', 'clear', 'cp']);
  });
});

describe('het scherm leegmaken', () => {
  it('clear en Ctrl+L laten alleen de prompt staan, Ctrl+L met de regel erachter', async () => {
    await open();
    await typ('echo hoi\r');
    await typ('clear\r');
    expect(scherm()).toEqual([PROMPT]);
    await typ('echo hoi\r');
    await typ('echo nog');
    await typ('\x0c');
    expect(scherm()).toEqual([`${PROMPT} echo nog`]);
  });

  // Het scherm werd pas na de hele regel gewist, en dan was de uitvoer van
  // wat er na clear kwam ook weg.
  it('wat na clear op dezelfde regel komt, blijft staan', async () => {
    await open();
    await typ('echo voor; clear; echo na; echo nog\r');
    expect(scherm()).toEqual(['na', 'nog', PROMPT]);
    await typ('echo na; clear\r');
    expect(scherm()).toEqual([PROMPT]);
  });
});

describe('een opdracht', () => {
  const stand = () =>
    screen.getAllByRole('listitem').map((li) => li.textContent?.startsWith('✓') ?? false);

  it('vinkt elk doel af, en zegt als het klaar is', async () => {
    await open({ opdracht: '1.1.a' });
    expect(stand()).toEqual([false, false, false]);
    await typ('hostname\r');
    expect(stand()).toEqual([true, false, false]);
    expect(screen.getByText(/Het vinkje komt zodra/)).toBeTruthy();
    await typ('uname\r');
    await typ('ls /etc\r');
    expect(stand()).toEqual([true, true, true]);
    expect(screen.getByText(/^Klaar\./)).toBeTruthy();
  });

  it('zegt waarom het zo niet meer lukt, en begint opnieuw zonder wat er stond', async () => {
    await open({ opdracht: '1.2.a' });
    await typ('cd /var/log\r');
    await typ('cd /var/www/html\r');
    expect(screen.getByText(/Je staat in \/var\/www\/html/)).toBeTruthy();
    await typ('half');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Opnieuw beginnen' }));
      await verwerkt();
    });
    expect(stand()).toEqual([false, false, false]);
    expect(screen.queryByText(/Je staat in/)).toBeNull();
    expect(scherm().at(-1)).toBe(PROMPT);
    await typ('pwd\r');
    expect(scherm().slice(-3)).toEqual([`${PROMPT} pwd`, '/home/student', PROMPT]);
  });

  it('een opdracht die niet bestaat, is een fout in de les', () => {
    const stil = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<LinuxTerminal opdracht="9.9.z" />)).toThrow(/onbekende opdracht 9.9.z/);
    stil.mockRestore();
  });
});

describe('in een les-tabblad', () => {
  it('start pas als zijn tabblad open is, en past zich dan aan', async () => {
    render(
      <LesTabs>
        <LesTab id="uitleg" label="Uitleg" titel="Uitleg">
          <p>de uitleg</p>
        </LesTab>
        <LesTab id="opdracht" label="Opdracht" titel="Opdracht">
          <LinuxTerminal opdracht="1.1.a" />
        </LesTab>
      </LesTabs>,
    );
    await act(async () => {
      for (const meet of meters) meet();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(xterm.termen).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: /Opdracht/ }));
    await act(async () => {
      for (const meet of meters) meet();
      await vi.waitFor(() => expect(xterm.termen).toHaveLength(1));
    });
    await vi.waitFor(() => expect(xterm.past).toBeGreaterThan(0));
    // Nog een meting start geen tweede.
    await act(async () => {
      for (const meet of meters) meet();
    });
    expect(xterm.termen).toHaveLength(1);
  });

  it('ruimt zijn terminal op als de leerling de les verlaat', async () => {
    await open();
    cleanup();
    expect(xterm.weg).toBe(1);
  });
});
