// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { algemeneConfig } from '../algemeen';
import type { CheckerConfig } from '../types';
import { CheckerInner } from './CheckerInner';
import type { Bewaard } from './exportPdf';

// Een middag nakijken: projecten uploaden, beoordelen, vragen markeren, de PDF
// bewaren en opruimen, met de knoppen en de echte vensters. Wat hier fout gaat,
// komt op het rapport van de verkeerde leerling. Alleen het maken van de PDF is
// nagemaakt (jsdom tekent niets); zonder IndexedDB bewaart de nakijker in het
// geheugen van de pagina.

const pdf = vi.hoisted(() => ({
  namen: [] as string[],
  klaar: null as null | ((b: Bewaard) => void),
  mis: null as null | ((e: Error) => void),
}));
vi.mock('./exportPdf', async (echt) => ({
  ...(await echt<typeof import('./exportPdf')>()),
  exportReportToPdf: (_el: HTMLElement, _klasse: string, naam: string) => {
    pdf.namen.push(naam);
    return new Promise<Bewaard>((ja, nee) => {
      pdf.klaar = ja;
      pdf.mis = nee;
    });
  },
}));

const config: CheckerConfig = {
  ...algemeneConfig({ storageKey: 'coderius:test:docent', naam: 'Test' }),
  compact: false,
  overzicht: undefined,
  subjects: [{ id: 'py', label: 'Python' }],
  tracks: [
    { id: 'n1', label: 'Niveau 1' },
    { id: 'n2', label: 'Niveau 2' },
  ],
  concepts: [
    {
      id: 'print',
      subject: 'py',
      group: 'Uitvoer',
      label: 'print gebruiken',
      level: 'basis',
      detect: { type: 'regex', pattern: /\bprint\(/g },
    },
    {
      id: 'lus',
      subject: 'py',
      group: 'Lussen',
      label: 'for-lus',
      level: { n1: null, n2: 'gevorderd' },
      detect: { type: 'regex', pattern: /^\s*for /gm },
    },
    {
      id: 'rijdt',
      subject: 'py',
      group: 'Robot',
      label: 'de robot rijdt',
      level: 'gevorderd',
      detect: { type: 'handmatig' },
    },
  ],
  pdfFilename: () => 'Beoordeling.pdf',
  ide: { url: 'https://voorbeeld.test/ide/' },
};

beforeAll(() => {
  // jsdom kent showModal, close en scrollIntoView niet.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  sessionStorage.setItem(config.teacher.storageKey, '1');
  Object.assign(pdf, { namen: [], klaar: null, mis: null });
});
afterEach(() => {
  cleanup();
  for (const d of Array.from(document.querySelectorAll('dialog'))) d.remove();
  vi.restoreAllMocks();
});

const knop = (naam: string | RegExp) =>
  screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const opmerkingen = () =>
  screen.getByLabelText('Opmerkingen voor de leerling') as HTMLTextAreaElement;
const leerling = () => (screen.getByLabelText('Leerling') as HTMLInputElement).value;
const lijst = () =>
  screen
    .queryAllByRole('button', { name: /^Beoordeling van .* verwijderen$/ })
    .map((b) =>
      (b.getAttribute('aria-label') ?? '').replace(/^Beoordeling van | verwijderen$/g, ''),
    )
    .sort();

const teken = (c: CheckerConfig = config) =>
  render(<CheckerInner config={c} variant="docent" />).container;

async function upload(container: HTMLElement, naam: string, code: string, pad = 'main.py') {
  fireEvent.change(screen.getByLabelText('Naam van de leerling'), { target: { value: naam } });
  const bestand = new File([code], pad);
  // De File van jsdom kent arrayBuffer niet; een browser wel.
  Object.defineProperty(bestand, 'arrayBuffer', {
    value: async () => new TextEncoder().encode(code).buffer,
  });
  fireEvent.change(
    container.querySelector('input[type=file]:not([webkitdirectory])') as HTMLInputElement,
    { target: { files: [bestand] } },
  );
  await waitFor(() => expect(leerling()).toBe(naam));
}

/** Het venster met de vraag, niet dat van de code. */
const antwoord = async (tekst: string) => {
  await waitFor(() => expect(document.querySelector('dialog.coderius-dialoog')).not.toBeNull());
  const d = document.querySelector('dialog.coderius-dialoog') as HTMLElement;
  fireEvent.click(within(d).getByText(tekst));
  await act(async () => {});
};

describe('beoordelen', () => {
  it('wat de docent invult, blijft bij zijn eigen leerling', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    fireEvent.change(opmerkingen(), { target: { value: 'Mooi, Sam' } });
    fireEvent.click(knop(/de robot rijdt/));
    expect(knop(/de robot rijdt/).getAttribute('aria-pressed')).toBe('true');

    await upload(c, 'Noor', 'x = 1\n');
    expect(opmerkingen().value).toBe('');
    expect(knop(/de robot rijdt/).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Sam/ }));
    await waitFor(() => expect(leerling()).toBe('Sam'));
    expect(opmerkingen().value).toBe('Mooi, Sam');
    expect(knop(/de robot rijdt/).getAttribute('aria-pressed')).toBe('true');
    // Nog een klik haalt het vinkje weer weg.
    fireEvent.click(knop(/de robot rijdt/));
    expect(knop(/de robot rijdt/).getAttribute('aria-pressed')).toBe('false');
  });

  it('een leerroute laat zijn eigen concepten zien, en geldt ook voor de volgende', async () => {
    const c = teken();
    await upload(c, 'Sam', 'for i in range(3):\n    print(i)\n');
    expect(screen.queryByText(/for-lus/)).toBeNull();
    fireEvent.click(knop('Niveau 2'));
    expect(knop('Niveau 2').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/for-lus/)).toBeTruthy();
    await upload(c, 'Noor', 'print(1)\n');
    expect(knop('Niveau 2').getAttribute('aria-pressed')).toBe('true');
  });

  it('een klik op een niveau filtert de lijst, een tweede zet het filter uit', async () => {
    await upload(teken(), 'Sam', 'print(1)\n');
    const basis = () => knop(/Basisconcepten/);
    fireEvent.click(basis());
    expect(screen.queryByText(/de robot rijdt/)).toBeNull();
    fireEvent.click(basis());
    expect(screen.getByText(/de robot rijdt/)).toBeTruthy();
  });

  it('een andere naam staat ook in de lijst; een leeg veld wist hem niet', async () => {
    await upload(teken(), 'Sam', 'print(1)\n');
    fireEvent.change(screen.getByLabelText('Leerling'), { target: { value: '' } });
    expect(lijst()).toEqual(['Sam']);
    fireEvent.change(screen.getByLabelText('Leerling'), { target: { value: 'Sam de Vries' } });
    expect(lijst()).toEqual(['Sam de Vries']);
  });
});

describe('vragen voor het mondeling', () => {
  it('regels markeren bij een concept, de vraag stellen en beoordelen', async () => {
    await upload(teken(), 'Sam', 'a = 1\nprint(a)\n');
    fireEvent.click(knop(/print gebruiken/));
    const code = screen.getByRole('list', { name: 'main.py' });
    fireEvent.click(within(code).getByRole('button', { name: 'Regel 1 kiezen' }));
    fireEvent.click(within(code).getByRole('button', { name: 'Regel 2 kiezen' }), {
      shiftKey: true,
    });
    fireEvent.change(screen.getByLabelText('Vraag bij deze regels'), {
      target: { value: 'Wat staat er in a?' },
    });
    fireEvent.click(knop('Markeer als vraag'));
    fireEvent.click(knop('Sluiten'));

    const vraag = screen.getByLabelText('Vraag 1') as HTMLInputElement;
    expect(vraag.value).toBe('Wat staat er in a?');
    fireEvent.change(vraag, { target: { value: 'Waarom a?' } });
    expect((screen.getByLabelText('Vraag 1') as HTMLInputElement).value).toBe('Waarom a?');
    // De plek van de vraag opent de code weer, met de vraag als titel.
    fireEvent.click(screen.getByRole('button', { name: /main\.py.*1.*2/ }));
    expect(screen.getByRole('heading', { name: 'Waarom a?' })).toBeTruthy();
  });
});

describe('de PDF', () => {
  const maak = async () => {
    fireEvent.click(knop('Opslaan als PDF'));
    await waitFor(() => expect(pdf.klaar).not.toBeNull());
  };
  const klaar = async () => {
    await act(async () => pdf.klaar?.({ plek: 'gekozen' }));
  };

  it('heeft de naam van de leerling, en daarna kan de beoordeling weg', async () => {
    await upload(teken(), 'Sam', 'print(1)\n');
    await maak();
    expect(pdf.namen).toEqual([expect.stringContaining('Sam')]);
    await klaar();
    expect(screen.getByText(/PDF opgeslagen\./)).toBeTruthy();
    fireEvent.click(knop('Verwijder deze beoordeling'));
    await antwoord('Verwijderen');
    await waitFor(() => expect(lijst()).toEqual([]));
    expect(screen.queryByLabelText('Opmerkingen voor de leerling')).toBeNull();
  });

  it('zolang hij gemaakt wordt, kan er geen andere leerling open', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    await upload(c, 'Noor', 'print(2)\n');
    await maak();
    expect(knop(/^Sam/).disabled).toBe(true);
    expect(knop('PDF maken...').disabled).toBe(true);
    await klaar();
    expect(knop(/^Sam/).disabled).toBe(false);
    expect(leerling()).toBe('Noor');
  });

  it('typt de docent intussen door, dan blijft de beoordeling staan', async () => {
    // Die opmerking staat niet in de PDF, en was met één klik weg.
    await upload(teken(), 'Sam', 'print(1)\n');
    await maak();
    await new Promise((r) => setTimeout(r, 5));
    fireEvent.change(opmerkingen(), { target: { value: 'nog iets' } });
    await klaar();
    expect(screen.queryByRole('button', { name: 'Verwijder deze beoordeling' })).toBeNull();
    expect(opmerkingen().value).toBe('nog iets');
  });

  it('mislukt hij, dan staat de reden erbij en kan het opnieuw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await upload(teken(), 'Sam', 'print(1)\n');
    await maak();
    await act(async () => pdf.mis?.(new Error('geen plek')));
    expect(screen.getByText(/mislukt \(geen plek\)/)).toBeTruthy();
    expect(knop('Opslaan als PDF').disabled).toBe(false);
  });
});

describe('opruimen', () => {
  it('één beoordeling weg: de vraag noemt de naam, en het open rapport blijft', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    await upload(c, 'Noor', 'print(2)\n');
    fireEvent.click(knop('Beoordeling van Sam verwijderen'));
    expect(document.querySelector('dialog.coderius-dialoog')?.textContent).toContain('van Sam');
    await antwoord('Annuleren');
    expect(lijst()).toEqual(['Noor', 'Sam']);
    fireEvent.click(knop('Beoordeling van Sam verwijderen'));
    await antwoord('Verwijderen');
    await waitFor(() => expect(lijst()).toEqual(['Noor']));
    expect(leerling()).toBe('Noor');
  });

  it('alles weg sluit ook het open rapport', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    await upload(c, 'Noor', 'print(2)\n');
    fireEvent.click(knop('Alle beoordelingen verwijderen'));
    await antwoord('Alles verwijderen');
    await waitFor(() => expect(lijst()).toEqual([]));
    expect(screen.queryByLabelText('Leerling')).toBeNull();
  });
});

describe('uploaden en openen in de Online Editor', () => {
  it('een upload die niet lukt, laat geen rapport van de vorige leerling staan', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    const kapot = new File(['geen zip'], 'project.zip');
    Object.defineProperty(kapot, 'arrayBuffer', {
      value: async () => new TextEncoder().encode('geen zip').buffer,
    });
    fireEvent.change(
      c.querySelector('input[type=file]:not([webkitdirectory])') as HTMLInputElement,
      { target: { files: [kapot] } },
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText('Leerling')).toBeNull());
    expect(screen.queryByText(/print gebruiken/)).toBeNull();
    expect(lijst()).toEqual(['Sam']);
  });

  it('zonder HTML kan het project niet naar de editor; een geblokkeerde pop-up zegt dat', async () => {
    const c = teken();
    await upload(c, 'Sam', 'print(1)\n');
    expect(knop('Bekijk in Online Editor').disabled).toBe(true);
    await upload(c, 'Noor', '<h1>Hoi</h1>', 'index.html');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    fireEvent.click(knop('Bekijk in Online Editor'));
    expect(open).toHaveBeenCalledWith('https://voorbeeld.test/ide/import', '_blank');
    expect(screen.getByText(/De pop-up werd geblokkeerd/)).toBeTruthy();
  });
});
