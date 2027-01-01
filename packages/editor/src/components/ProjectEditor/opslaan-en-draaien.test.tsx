// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Runner } from '../../runners/types';
import type { Project } from '../../vfs/types';
import ProjectEditorImpl from './ProjectEditorImpl';
import { projectNaarZip } from './zip';

// De hele editor, met een nagemaakte opslag, runner en Monaco (een textarea):
// wat er opgeslagen is op het moment dat het programma start, en wat de
// leerling ziet als opslaan niet lukt.

const wereld = vi.hoisted(() => ({
  kast: new Map<string, unknown>(),
  vol: false,
  bijRun: [] as { code: string; opgeslagen: string | undefined }[],
  init: 0,
  meldingen: [] as string[],
  bevestig: false,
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
      wereld.kast.delete(key);
    },
    update: async (key: string, maak: (nu: unknown) => unknown) =>
      schrijf(key, maak(wereld.kast.get(key))),
  };
});
vi.mock('@docusaurus/useBaseUrl', () => ({ default: (pad: string) => pad }));
// De melding boven de code en de knop Aa gebruiken Link van Docusaurus.
vi.mock('@coderius/shared/components/FoutMelding', () => ({ default: () => null }));
vi.mock('@coderius/shared/components/EditorHulp', () => ({
  default: () => null,
  SNELTOETSEN_MONACO: [],
}));
vi.mock('../../lib/siteId', () => ({ useSiteId: () => 'ide' }));
vi.mock('@coderius/shared/dialoog', () => ({
  meld: async (tekst: string) => {
    wereld.meldingen.push(tekst);
  },
  bevestig: async () => wereld.bevestig,
  vraag: async () => null,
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
        onMount({ addCommand: () => {} }, { KeyMod: {}, KeyCode: {} });
      }, []);
      return (
        <textarea aria-label="code" value={value} onChange={(e) => onChange(e.target.value)} />
      );
    },
  };
});

const inOpslag = () => (wereld.kast.get('project:p') as Project | undefined)?.files['main.py'];

vi.mock('../../runners/registry', () => ({
  RUNNER_META: { fastapi: { label: 'Python met FastAPI', description: '' } },
  createRunner: async (): Promise<Runner> => ({
    id: 'fastapi',
    label: 'FastAPI',
    languages: { py: 'python' },
    capabilities: { stop: false, preview: false, connect: false, autoRun: false },
    laadVooraf: true,
    init: async (onState) => {
      wereld.init += 1;
      onState('ready');
    },
    run: async (ctx) => {
      wereld.bijRun.push({ code: ctx.files['main.py'], opgeslagen: inOpslag() });
    },
    dispose: () => {},
  }),
}));

const project: Project = {
  id: 'p',
  name: 'Gastenboek',
  runnerId: 'fastapi',
  entry: 'main.py',
  files: { 'main.py': 'oud' },
  folders: [],
  createdAt: 1,
  updatedAt: 1,
};

const open = async () => {
  render(<ProjectEditorImpl runners={['fastapi']} storagePrefix="proef" />);
  return (await screen.findByLabelText('code')) as HTMLTextAreaElement;
};
const typ = (veld: HTMLElement, value: string) => fireEvent.change(veld, { target: { value } });

beforeEach(() => {
  wereld.kast.clear();
  wereld.kast.set('project:p', project);
  wereld.kast.set('project-index', [
    { id: 'p', name: 'Gastenboek', runnerId: 'fastapi', updatedAt: 1 },
  ]);
  localStorage.clear();
  Object.assign(wereld, { vol: false, bijRun: [], init: 0, meldingen: [], bevestig: false });
});
afterEach(cleanup);

describe('de editor: opslaan en draaien', () => {
  it('slaat eerst op en draait dan, ook direct na het typen', async () => {
    // Een eindeloze lus bevroor het tabblad vóór het opslaan van een halve
    // seconde later, en de laatste wijziging was weg.
    const veld = await open();
    typ(veld, 'while True: pass');
    fireEvent.click(screen.getByRole('button', { name: /Uitvoeren/ }));
    await waitFor(() => expect(wereld.bijRun).toHaveLength(1));
    expect(wereld.bijRun[0]).toEqual({ code: 'while True: pass', opgeslagen: 'while True: pass' });
  });

  it('zegt dat opslaan niet lukt, één keer, en draait toch', async () => {
    const veld = await open();
    wereld.vol = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    typ(veld, 'past niet');
    fireEvent.click(screen.getByRole('button', { name: /Uitvoeren/ }));
    expect(await screen.findByText('Niet opgeslagen')).toBeTruthy();
    await waitFor(() => expect(wereld.bijRun).toHaveLength(1));
    typ(veld, 'past nog steeds niet');
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(wereld.meldingen).toHaveLength(1);
    expect(wereld.meldingen[0]).toContain('Downloaden (.zip)');
    // Lukt het weer, dan zegt de balk dat ook.
    wereld.vol = false;
    typ(veld, 'past weer');
    expect(await screen.findByText('Opgeslagen')).toBeTruthy();
    expect(inOpslag()).toBe('past weer');
  });

  it('neemt de versie uit een ander tabblad over als je terugkomt', async () => {
    const veld = await open();
    wereld.kast.set('project:p', { ...project, files: { 'main.py': 'nieuw' }, updatedAt: 9 });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(veld.value).toBe('nieuw'));
    // Sluiten schrijft de oude versie niet terug.
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(inOpslag()).toBe('nieuw');
  });

  it('zet elke wijziging meteen als noodkopie weg, en ruimt die op na het opslaan', async () => {
    // Laadt Python net op de achtergrond, dan wacht de browser bij het sluiten
    // niet op de pagina: de noodkopie moet er dan al staan.
    const veld = await open();
    const nood = () => Object.keys(localStorage).filter((k) => k.includes('noodkopie'));
    typ(veld, 'net getypt');
    expect(nood()).toHaveLength(1);
    expect(localStorage.getItem(nood()[0])).toContain('net getypt');
    expect(await screen.findByText('Opgeslagen')).toBeTruthy();
    await waitFor(() => expect(inOpslag()).toBe('net getypt'));
    await waitFor(() => expect(nood()).toEqual([]));
  });

  it('laadt de runner zodra de code in beeld is, zonder klik', async () => {
    await open();
    await waitFor(() => expect(wereld.init).toBe(1));
    expect(wereld.bijRun).toEqual([]);
  });
});

describe('een zip openen', () => {
  const zipBestand = (inhoud: Uint8Array, naam = 'Gastenboek.zip') => {
    const bestand = new File([inhoud as BlobPart], naam);
    // jsdom kent File.arrayBuffer niet in elke versie.
    Object.defineProperty(bestand, 'arrayBuffer', { value: async () => inhoud.slice().buffer });
    return bestand;
  };
  const kies = (bestand: File) =>
    fireEvent.change(document.querySelector('[data-zip-invoer]') as HTMLInputElement, {
      target: { files: [bestand] },
    });
  const projecten = () =>
    [...wereld.kast].filter(([k]) => k.startsWith('project:')).map(([, p]) => p as Project);

  it('wordt een nieuw project naast het project dat al zo heet', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw project' }));
    expect(screen.getByRole('button', { name: /Een \.zip openen/ })).toBeTruthy();
    kies(zipBestand(projectNaarZip({ ...project, files: { 'main.py': 'uit de zip' } })));
    const veld = (await screen.findByDisplayValue('uit de zip')) as HTMLTextAreaElement;
    expect(veld).toBeTruthy();
    await waitFor(() => expect(projecten()).toHaveLength(2));
    expect(inOpslag()).toBe('oud');
    expect(projecten().find((p) => p.id !== 'p')).toMatchObject({
      name: 'Gastenboek (2)',
      runnerId: 'fastapi',
      entry: 'main.py',
    });
  });

  it('die geen zip is, geeft een melding en laat het project staan', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw project' }));
    kies(zipBestand(new TextEncoder().encode('geen zip, maar wel lang genoeg om te lezen')));
    await waitFor(() => expect(wereld.meldingen).toHaveLength(1));
    expect(wereld.meldingen[0]).toContain('geen zip');
    expect(projecten()).toHaveLength(1);
    // De kaarten doen het weer.
    const kaart = screen.getByRole('button', { name: /Een \.zip openen/ }) as HTMLButtonElement;
    expect(kaart.disabled).toBe(false);
  });

  it('die je in een project uploadt, kan een project worden of een bestand', async () => {
    await open();
    const upload = () =>
      fireEvent.change(document.querySelector('aside input[type=file]') as HTMLInputElement, {
        target: {
          files: [zipBestand(projectNaarZip({ ...project, files: { 'main.py': 'uit de zip' } }))],
        },
      });
    upload();
    await waitFor(() =>
      expect((wereld.kast.get('project:p') as Project).files['Gastenboek.zip']).toMatch(/^data:/),
    );
    expect(projecten()).toHaveLength(1);
    wereld.bevestig = true;
    upload();
    expect(await screen.findByDisplayValue('uit de zip')).toBeTruthy();
  });
});
