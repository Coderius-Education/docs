// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Runner } from '../../runners/types';
import type { Project } from '../../vfs/types';
import ProjectEditorImpl from './ProjectEditorImpl';

// Bestanden en projecten beheren zoals een leerling het doet: met de knoppen en
// de echte vensters. Alleen de opslag, de runner en Monaco zijn nagemaakt.
// Opslaan en draaien staan in opslaan-en-draaien.test.tsx.

const wereld = vi.hoisted(() => ({
  kast: new Map<string, unknown>(),
  vol: false,
  weigertVerwijderen: false,
  runs: [] as string[],
  naast: [] as string[],
  downloads: [] as string[],
  toetsen: new Map<number, () => void>(),
}));

vi.mock('idb-keyval', () => {
  const schrijf = (key: string, waarde: unknown) => {
    if (wereld.vol) throw new DOMException('vol', 'QuotaExceededError');
    wereld.kast.set(key, waarde);
  };
  return {
    createStore: () => null,
    get: async (key: string) => wereld.kast.get(key),
    set: async (key: string, waarde: unknown) => schrijf(key, waarde),
    del: async (key: string) => {
      if (wereld.weigertVerwijderen) throw new Error('dicht');
      wereld.kast.delete(key);
    },
    update: async (key: string, maak: (nu: unknown) => unknown) =>
      schrijf(key, maak(wereld.kast.get(key))),
  };
});
vi.mock('@docusaurus/useBaseUrl', () => ({ default: (pad: string) => pad }));
vi.mock('@coderius/shared/components/FoutMelding', () => ({ default: () => null }));
vi.mock('@coderius/shared/components/EditorHulp', () => ({
  default: () => null,
  SNELTOETSEN_MONACO: [],
}));
vi.mock('../../lib/siteId', () => ({ useSiteId: () => 'ide' }));
vi.mock('../../lib/download', () => ({
  downloadBestand: (_inhoud: unknown, naam: string) => wereld.downloads.push(naam),
}));
vi.mock('../../monaco/MonacoPane', async () => {
  const { useEffect } = await import('react');
  return {
    default: function Nep({
      value,
      onChange,
      onMount,
    }: { value: string; onChange: (v: string) => void; onMount: (e: object, m: object) => void }) {
      useEffect(() => {
        onMount(
          { addCommand: (toets: number, doe: () => void) => wereld.toetsen.set(toets, doe) },
          { KeyMod: { CtrlCmd: 0 }, KeyCode: { Enter: 1, KeyS: 2 } },
        );
      }, []);
      return (
        <textarea aria-label="code" value={value} onChange={(e) => onChange(e.target.value)} />
      );
    },
  };
});
vi.mock('../../runners/registry', () => ({
  RUNNER_META: { fastapi: { label: 'Python met FastAPI', description: '' } },
  createRunner: async (): Promise<Runner> => ({
    id: 'fastapi',
    label: 'FastAPI',
    languages: { py: 'python' },
    capabilities: { stop: false, preview: false, connect: false, autoRun: false },
    init: async (onState) => onState('ready'),
    run: async (ctx) => {
      wereld.runs.push(ctx.entry);
    },
    runFile: async (ctx) => {
      wereld.naast.push(ctx.entry);
    },
    dispose: () => {},
  }),
}));

const maak = (id: string, name: string, updatedAt: number, code: string): Project => ({
  id,
  name,
  runnerId: 'fastapi',
  entry: 'main.py',
  files: { 'main.py': code, 'data/namen.txt': 'Sam' },
  folders: [],
  createdAt: 1,
  updatedAt,
});
const zet = (...projecten: Project[]) => {
  for (const p of projecten) wereld.kast.set(`project:${p.id}`, p);
  wereld.kast.set(
    'project-index',
    projecten.map(({ id, name, runnerId, updatedAt }) => ({ id, name, runnerId, updatedAt })),
  );
};
const nu = (id = 'p') => wereld.kast.get(`project:${id}`) as Project;
const open = async () => {
  render(<ProjectEditorImpl runners={['fastapi']} storagePrefix="proef" />);
  return (await screen.findByLabelText('code')) as HTMLTextAreaElement;
};
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));
const venster = async () => {
  await waitFor(() => expect(document.querySelector('dialog')).not.toBeNull());
  return document.querySelector('dialog') as HTMLDialogElement;
};
/** Antwoordt in het open venster: met een naam, en op de knop met die tekst. */
const antwoord = async (knop: string, tekst?: string) => {
  const d = await venster();
  if (tekst !== undefined)
    fireEvent.change(d.querySelector('input') as HTMLInputElement, { target: { value: tekst } });
  fireEvent.click(within(d).getByText(knop));
  await act(async () => {});
  return d;
};
const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent);
const actief = () => screen.getByRole('tab', { selected: true }).textContent;
const boom = () =>
  Array.from(document.querySelectorAll('aside li > div > :nth-child(2)')).map((e) =>
    (e.textContent ?? '').replace(/\s*▸$/, ''),
  );

beforeAll(() => {
  // jsdom kent showModal en close niet.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  wereld.kast.clear();
  wereld.toetsen.clear();
  localStorage.clear();
  Object.assign(wereld, {
    vol: false,
    weigertVerwijderen: false,
    runs: [],
    naast: [],
    downloads: [],
  });
  zet(maak('p', 'Gastenboek', 2, 'print(1)'), maak('q', 'Rekenen', 1, 'print(2)'));
});
afterEach(() => {
  cleanup();
  for (const d of Array.from(document.querySelectorAll('dialog'))) d.remove();
  vi.restoreAllMocks();
});

describe('bestanden beheren', () => {
  it('een nieuw bestand gaat open, en staat in de opslag', async () => {
    const veld = await open();
    klik('Nieuw bestand');
    await antwoord('Maken', 'templates/index.html');
    expect(tabs()).toEqual(['main.py', 'index.html']);
    expect(actief()).toBe('index.html');
    expect(veld.value).toBe('');
    expect(boom()).toEqual(['data', 'namen.txt', 'templates', 'index.html', 'main.py']);
    await waitFor(() => expect(nu().files['templates/index.html']).toBe(''));
  });

  it('een naam die niet kan, houdt het venster open met de reden erbij', async () => {
    await open();
    // Een bestand `templates`, en daarna een bestand ín templates: dat kan
    // Python niet klaarzetten, en het project draaide niet meer.
    klik('Nieuw bestand');
    await antwoord('Maken', 'templates');
    klik('Nieuw bestand');
    const d = await antwoord('Maken', 'templates/index.html');
    expect(d.textContent).toContain('"templates" is een bestand');
    await antwoord('Maken', 'data');
    expect(d.textContent).toContain('al een map met deze naam');
    await antwoord('Maken', 'main.py');
    expect(d.textContent).toContain('al een bestand met deze naam');
    await antwoord('Maken', 'a//b');
    expect(d.textContent).toContain('geen geldige bestandsnaam');
    await antwoord('Annuleren');
    expect(document.querySelector('dialog')).toBeNull();
    expect(boom()).toEqual(['data', 'namen.txt', 'main.py', 'templates']);
  });

  it('een nieuwe map, en niet een die al bestaat of zo heet als een bestand', async () => {
    await open();
    klik('Nieuwe map');
    await antwoord('Maken', 'static');
    expect(boom()).toContain('static');
    klik('Nieuwe map');
    const d = await antwoord('Maken', 'static');
    expect(d.textContent).toContain('al een map met deze naam');
    await antwoord('Maken', 'main.py');
    expect(d.textContent).toContain('al een bestand met deze naam');
    await antwoord('Annuleren');
    await waitFor(() => expect(nu().folders).toEqual(['static']));
  });

  it('hernoemen neemt het tabblad mee, en het startbestand blijft het startbestand', async () => {
    await open();
    klik('main.py een andere naam geven');
    await antwoord('Hernoemen', 'app.py');
    expect(tabs()).toEqual(['app.py']);
    await waitFor(() => expect(nu().entry).toBe('app.py'));
    expect(nu().files['app.py']).toBe('print(1)');

    fireEvent.click(screen.getByTitle('data/namen.txt'));
    klik('data een andere naam geven');
    await antwoord('Hernoemen', 'gegevens');
    await waitFor(() => expect(nu().files['gegevens/namen.txt']).toBe('Sam'));
    expect((screen.getByLabelText('code') as HTMLTextAreaElement).value).toBe('Sam');
  });

  it('verwijderen vraagt het eerst, en sluit het tabblad', async () => {
    await open();
    fireEvent.click(screen.getByTitle('data/namen.txt'));
    expect(tabs()).toEqual(['main.py', 'namen.txt']);
    klik('data/namen.txt verwijderen');
    await antwoord('Annuleren');
    expect(boom()).toContain('namen.txt');
    klik('data verwijderen');
    await antwoord('Verwijderen');
    expect(tabs()).toEqual(['main.py']);
    await waitFor(() => expect(Object.keys(nu().files)).toEqual(['main.py']));
  });

  it('het startbestand kan niet weg', async () => {
    await open();
    klik('main.py verwijderen');
    const d = await antwoord('OK');
    expect(d.textContent).toContain('main.py is het bestand dat Uitvoeren start');
    expect(boom()).toContain('main.py');
  });

  it('een tabblad sluiten laat het bestand staan en toont het vorige', async () => {
    const veld = await open();
    fireEvent.click(screen.getByTitle('data/namen.txt'));
    fireEvent.click(screen.getAllByTitle('Tab sluiten')[1]);
    expect(tabs()).toEqual(['main.py']);
    expect(veld.value).toBe('print(1)');
    fireEvent.click(screen.getByTitle('Tab sluiten'));
    expect(screen.getByText('Open een bestand om te beginnen.')).toBeTruthy();
    expect(boom()).toEqual(['data', 'namen.txt', 'main.py']);
  });
});

describe('bestanden uploaden en slepen', () => {
  const bestand = (naam: string, tekst = 'x') => {
    const f = new File([tekst], naam);
    // jsdom kent File.text niet in elke versie.
    Object.defineProperty(f, 'text', { value: async () => tekst });
    return f;
  };
  const sleep = (waar: Element, files: File[]) => {
    const dataTransfer = { types: ['Files'], files };
    fireEvent.dragOver(waar, { dataTransfer });
    fireEvent.drop(waar, { dataTransfer });
  };
  const rij = (naam: string) => screen.getByText(naam).closest('li > div') as HTMLElement;

  it('op een map komen ze daarin, ernaast in de hoofdmap', async () => {
    await open();
    sleep(rij('data'), [bestand('b.py', 'B')]);
    await waitFor(() => expect(nu().files['data/b.py']).toBe('B'));
    expect(actief()).toBe('b.py');
    sleep(document.querySelector('aside') as Element, [bestand('c.py', 'C')]);
    await waitFor(() => expect(nu().files['c.py']).toBe('C'));
  });

  it('een bestand dat er al is, wordt pas na een ja vervangen', async () => {
    await open();
    const aside = document.querySelector('aside') as Element;
    sleep(aside, [bestand('main.py', 'nieuw')]);
    await antwoord('Overslaan');
    expect((screen.getByLabelText('code') as HTMLTextAreaElement).value).toBe('print(1)');
    sleep(aside, [bestand('main.py', 'nieuw')]);
    await antwoord('Vervangen');
    await waitFor(() => expect(nu().files['main.py']).toBe('nieuw'));
  });

  it('een bestand met de naam van een map komt er niet in, de rest wel', async () => {
    await open();
    sleep(document.querySelector('aside') as Element, [bestand('data'), bestand('d.py', 'D')]);
    const d = await antwoord('OK');
    expect(d.textContent).toContain('data kan niet in je project');
    await waitFor(() => expect(nu().files['d.py']).toBe('D'));
    expect(nu().files.data).toBeUndefined();
  });
});

describe('projecten beheren', () => {
  it('hernoemen, met een naam die niet leeg is', async () => {
    await open();
    klik('Hernoemen');
    const d = await antwoord('Hernoemen', '  ');
    expect(d.textContent).toContain('Geef het project een naam.');
    await antwoord('Hernoemen', ' Mijn gastenboek ');
    await waitFor(() => expect(nu().name).toBe('Mijn gastenboek'));
  });

  it('downloaden geeft een zip met de naam van het project', async () => {
    await open();
    klik('Downloaden (.zip)');
    await waitFor(() => expect(wereld.downloads).toEqual(['Gastenboek.zip']));
  });

  it('verwijderen opent het volgende project, en na het laatste de kaarten', async () => {
    const veld = await open();
    klik('Verwijderen');
    await antwoord('Annuleren');
    expect(nu()).toBeDefined();
    klik('Verwijderen');
    await antwoord('Verwijderen');
    await waitFor(() => expect(veld.value).toBe('print(2)'));
    expect(nu()).toBeUndefined();
    klik('Verwijderen');
    await antwoord('Verwijderen');
    expect(await screen.findByText('Waar wil je mee aan de slag?')).toBeTruthy();
    expect(wereld.kast.get('project-index')).toEqual([]);
  });

  it('een verwijderd project komt na herladen niet terug, ook niet als opslaan mislukte', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    zet(maak('p', 'Gastenboek', 2, 'print(1)'));
    const veld = await open();
    wereld.vol = true;
    fireEvent.change(veld, { target: { value: 'past niet' } });
    await antwoord('OK'); // "Niet opgeslagen"
    wereld.vol = false;
    klik('Verwijderen');
    await antwoord('Verwijderen');
    await screen.findByText('Waar wil je mee aan de slag?');
    window.dispatchEvent(new Event('pagehide'));
    cleanup();
    render(<ProjectEditorImpl runners={['fastapi']} storagePrefix="proef" />);
    expect(await screen.findByText('Waar wil je mee aan de slag?')).toBeTruthy();
    expect(nu()).toBeUndefined();
  });

  it('lukt verwijderen niet, dan blijft het project open en staat er een melding', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const veld = await open();
    wereld.weigertVerwijderen = true;
    klik('Verwijderen');
    await antwoord('Verwijderen');
    const d = await antwoord('OK');
    expect(d.textContent).toContain('Verwijderen is niet gelukt');
    expect(veld.value).toBe('print(1)');
  });

  it('een nieuw project van een kaart, naast wat er al is', async () => {
    await open();
    klik('Nieuw project');
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(screen.getByLabelText('code')).toBeTruthy();
    klik('Nieuw project');
    const kaart = screen
      .getAllByRole('button')
      .find((b) => b.className.includes('templateCard') && !/\.zip/.test(b.textContent ?? ''));
    fireEvent.click(kaart as HTMLElement);
    await antwoord('Maken', 'Mijn app');
    await waitFor(() =>
      expect([...wereld.kast.values()].some((p) => (p as Project).name === 'Mijn app')).toBe(true),
    );
    expect(nu().name).toBe('Gastenboek');
    expect(nu('q').name).toBe('Rekenen');
  });
});

describe('draaien en de sneltoetsen in de code', () => {
  it('Ctrl+S slaat meteen op, Ctrl+Enter draait', async () => {
    const veld = await open();
    fireEvent.change(veld, { target: { value: 'meteen' } });
    await act(async () => wereld.toetsen.get(2)?.());
    expect(nu().files['main.py']).toBe('meteen');
    await act(async () => wereld.toetsen.get(1)?.());
    await waitFor(() => expect(wereld.runs).toEqual(['main.py']));
  });

  it('een ander .py-bestand draait naast de app, en niet main.py', async () => {
    await open();
    klik('Nieuw bestand');
    await antwoord('Maken', 'vraag.py');
    await waitFor(() => expect(wereld.toetsen.size).toBe(2));
    klik(/^Draai vraag\.py/);
    await waitFor(() => expect(wereld.naast).toEqual(['vraag.py']));
    expect(wereld.runs).toEqual([]);
  });
});
