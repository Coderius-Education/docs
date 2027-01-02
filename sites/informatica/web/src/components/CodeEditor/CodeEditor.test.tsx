// @vitest-environment jsdom
import { EditorView } from '@codemirror/view';
import { HulpContext, PaneelContext } from '@coderius/shared/components/LesTabs/paneel';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeEditor } from './CodeEditor';

// Het oefenveld van web als geheel, met de echte CodeMirror. Het voorbeeld
// voert in jsdom niets uit: de test stuurt zelf de berichten die het script
// van buildDoc.ts stuurt. Of een pagina in het voorbeeld er goed uitziet en
// of het veld op het scherm past, ziet alleen een browser (meet-les-tabs).

vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => React.ReactNode }) => <>{children()}</>,
}));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

// De opslag zelf is echt; alleen de IndexedDB van de browser is hier een Map.
const kast = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@coderius/shared/oefenveld/opslag', async (echt) => {
  const module = await echt<typeof import('@coderius/shared/oefenveld/opslag')>();
  const maakOpslag: typeof module.maakOpslag = (opties) =>
    module.maakOpslag({
      ...opties,
      lade: null,
      kast: {
        get: async (sleutel) => kast.get(sleutel),
        set: async (sleutel, waarde) => {
          kast.set(sleutel, waarde);
        },
        del: async (sleutel) => {
          kast.delete(sleutel);
        },
      },
    });
  return { ...module, maakOpslag };
});

const dialoog = vi.hoisted(() => ({ zeker: true }));
vi.mock('@coderius/shared/dialoog', () => ({ bevestig: async () => dialoog.zeker }));

// jsdom rekent geen maten uit; CodeMirror vraagt ze wel.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

beforeEach(() => {
  kast.clear();
  dialoog.zeker = true;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Props = React.ComponentProps<typeof CodeEditor>;
/** Een veld op de pagina: wat een leerling ermee doet. */
async function veld(bak: HTMLElement) {
  await waitFor(() => expect(bak.querySelector('.cm-editor')).not.toBeNull());
  const view = () => {
    const open = Array.from(bak.querySelectorAll<HTMLElement>('.cm-editor')).find(
      (e) => !e.closest('[hidden]'),
    );
    const gevonden = open && EditorView.findFromDOM(open);
    if (!gevonden) throw new Error('geen editor');
    return gevonden;
  };
  const frame = () => bak.querySelector('iframe') as HTMLIFrameElement;
  const knop = (naam: RegExp) => {
    const gevonden = Array.from(bak.querySelectorAll('button')).find((b) =>
      naam.test(b.textContent ?? ''),
    );
    if (!gevonden) throw new Error(`geen knop ${naam}`);
    return gevonden;
  };
  return {
    frame,
    knop,
    view,
    klik: (naam: RegExp) => act(async () => void fireEvent.click(knop(naam))),
    code: () => view().state.doc.toString(),
    typ: (tekst: string) =>
      act(async () =>
        view().dispatch({ changes: { from: 0, to: view().state.doc.length, insert: tekst } }),
      ),
    /** Wat de pagina in het voorbeeld meldt. */
    meld: (bericht: object, van = frame().contentWindow) =>
      act(async () => {
        const id = /var veld = "(\w+)"/.exec(frame().srcdoc)?.[1];
        window.dispatchEvent(
          new MessageEvent('message', {
            data: { source: 'code-editor', veld: id, ...bericht },
            source: van,
          }),
        );
      }),
    melding: () => bak.querySelector('[data-fout-melding]')?.textContent ?? null,
  };
}
const open = async (props: Props) => veld(render(<CodeEditor {...props} />).container);
const JS_VELD: Props = {
  initialHtml: '<p>hoi</p>',
  initialJs: 'let teller = 0;',
  livePreview: false,
};
const log = (text: string) => ({ type: 'console', level: 'log', text });

describe('een veld met een Run-knop', () => {
  it('draait pas na Run, met wat de leerling typte', async () => {
    const v = await open(JS_VELD);
    expect(v.frame().srcdoc).toBe('');
    screen.getByText(/om je code te draaien/);
    await v.typ('<p>dag</p>');
    await v.klik(/script\.js/);
    await v.typ('let teller = 5;');
    expect(v.frame().srcdoc).toBe('');
    await v.klik(/Run/);
    expect(v.frame().srcdoc).toContain('<p>dag</p>');
    expect(v.frame().srcdoc).toContain('let teller = 5;');
    expect(screen.queryByText(/om je code te draaien/)).toBeNull();
  });

  it('Run begint opnieuw, ook als de code niet veranderde', async () => {
    const v = await open(JS_VELD);
    await v.klik(/Run/);
    const eerste = v.frame();
    await v.meld(log('een'));
    await v.klik(/Run/);
    expect(v.frame()).not.toBe(eerste);
    expect(screen.queryByText('een')).toBeNull();
  });

  it('Ctrl+Enter in de editor is Run', async () => {
    const v = await open(JS_VELD);
    await act(async () => {
      fireEvent.keyDown(v.view().contentDOM, { key: 'Enter', ctrlKey: true });
    });
    expect(v.frame().srcdoc).toContain('<p>hoi</p>');
    expect(v.code()).toBe('<p>hoi</p>');
  });

  it('toont de eerste fout boven het veld, tot de volgende Run', async () => {
    const v = await open(JS_VELD);
    await v.klik(/Run/);
    await v.meld({ type: 'fout', naam: 'TypeError', tekst: 'x is null' });
    await v.meld({ type: 'fout', naam: 'RangeError', tekst: 'iets anders' });
    expect(v.melding()).toMatch(/TypeError/);
    expect(v.melding()).not.toMatch(/RangeError/);
    await v.klik(/Run/);
    expect(v.melding()).toBeNull();
    await v.meld({ type: 'fout', naam: 'TypeError', tekst: 'x is null' });
    await v.klik(/Reset/);
    expect(v.melding()).toBeNull();
  });

  it('noemt de regel in het bestand van de leerling, niet die in het document', async () => {
    const v = await open({ ...JS_VELD, initialJs: 'let teller = 0;\n\nbestaatNiet();' });
    await v.klik(/Run/);
    const regel = v
      .frame()
      .srcdoc.split('\n')
      .findIndex((r) => r.includes('bestaatNiet();'));
    expect(regel).toBeGreaterThan(3);
    await v.meld({
      type: 'fout',
      naam: 'ReferenceError',
      tekst: 'bestaatNiet is not defined',
      regel: regel + 1,
      bron: 'about:srcdoc',
    });
    expect(v.melding()).toMatch(/Fout op regel 3 van script\.js: /);
  });

  it('wat de vorige pagina nog net verstuurde, hoort niet bij de nieuwe run', async () => {
    // Een timer die elke tik iets logt: dat bericht is al onderweg als de
    // leerling op Run klikt, en kwam anders in de lege console te staan.
    const v = await open(JS_VELD);
    await v.klik(/Run/);
    const oud = v.frame().contentWindow;
    await v.klik(/Run/);
    await v.meld({ type: 'fout', naam: 'TypeError', tekst: 'oud' }, oud);
    await v.meld(log('oude tik'), oud);
    expect(v.melding()).toBeNull();
    expect(screen.queryByText('oude tik')).toBeNull();
    await v.meld(log('nieuwe tik'));
    screen.getByText('nieuwe tik');
  });
});

describe('een veld dat meeloopt met het typen', () => {
  const LIVE: Props = { initialHtml: '<p>hoi</p>', initialCss: 'p { color: red }', debounceMs: 30 };
  const wacht = (ms = 80) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

  it('werkt het voorbeeld bij als de leerling even stopt, zonder Run-knop of melding', async () => {
    const v = await open(LIVE);
    expect(v.frame().srcdoc).toContain('<p>hoi</p>');
    expect(() => v.knop(/Run/)).toThrow();
    await v.typ('<p>dag</p>');
    await wacht();
    expect(v.frame().srcdoc).toContain('<p>dag</p>');
    await v.meld({ type: 'fout', naam: 'TypeError', tekst: 'halve code' });
    expect(v.melding()).toBeNull();
  });

  it('klapt de console open bij de eerste uitvoer', async () => {
    const v = await open(LIVE);
    expect(v.knop(/Console/).getAttribute('aria-expanded')).toBe('false');
    await v.meld(log('hallo'));
    expect(v.knop(/Console/).getAttribute('aria-expanded')).toBe('true');
    screen.getByText('hallo');
  });

  it('houdt de uitvoer als er na het laden niets meer verandert', async () => {
    // Na Reset, en bij werk dat uit de opslag terugkomt, staat de goede
    // pagina er meteen. De wachttijd na het typen liep daarna nog af en
    // maakte de console leeg, terwijl de pagina niet opnieuw draaide.
    const v = await open(LIVE);
    await v.typ('<p>dag</p>');
    await wacht();
    await v.klik(/Reset/);
    await v.meld(log('na reset'));
    await wacht();
    screen.getByText('na reset');
  });
});

describe('Reset', () => {
  it('zet elk bestand terug, ook de CSS en de JavaScript', async () => {
    const start = '<link rel="stylesheet" href="style.css">\n<p>hoi</p>';
    const v = await open({ ...JS_VELD, initialHtml: start, initialCss: 'p { color: red; }' });
    await v.typ('<p>dag</p>');
    await v.klik(/style\.css/);
    await v.typ('p { color: blue; }');
    await v.klik(/script\.js/);
    await v.typ('let teller = 5;');
    await v.klik(/Reset/);
    // CodeMirror wacht met andere tekst tot de leerling even niet typt.
    await waitFor(() => expect(v.code()).toBe('let teller = 0;'));
    await v.klik(/style\.css/);
    expect(v.code()).toBe('p { color: red; }');
    await v.klik(/index\.html/);
    expect(v.code()).toBe(start);
    // En Run draait de startcode, niet wat er nog in een ander bestand stond.
    await v.klik(/Run/);
    expect(v.frame().srcdoc).toContain('let teller = 0;');
    expect(v.frame().srcdoc).toContain('p { color: red; }');
  });
});

describe('meer velden op een pagina', () => {
  it('elk veld krijgt alleen de berichten van zijn eigen voorbeeld', async () => {
    const een = render(<CodeEditor {...JS_VELD} />).container;
    const twee = render(<CodeEditor {...JS_VELD} />).container;
    const a = await veld(een);
    const b = await veld(twee);
    await a.klik(/Run/);
    await b.klik(/Run/);
    await b.meld(log('van b'));
    expect(een.textContent).not.toContain('van b');
    expect(twee.textContent).toContain('van b');
  });
});

describe('werk dat bewaard blijft', () => {
  it('komt terug bij een volgend bezoek, en gaat weg met Reset na een ja', async () => {
    const eerste = render(<CodeEditor {...JS_VELD} />);
    let v = await veld(eerste.container);
    await v.typ('<p>mijn werk</p>');
    await waitFor(() => expect(kast.size).toBe(1), { timeout: 2000 });
    eerste.unmount();

    const tweede = render(<CodeEditor {...JS_VELD} />);
    v = await veld(tweede.container);
    expect(v.code()).toBe('<p>mijn werk</p>');
    screen.getByText('Bewaard in deze browser');

    dialoog.zeker = false;
    await v.klik(/Reset/);
    expect(v.code()).toBe('<p>mijn werk</p>');
    dialoog.zeker = true;
    await v.klik(/Reset/);
    expect(v.code()).toBe('<p>hoi</p>');
    await waitFor(() => expect(kast.size).toBe(0));
  });
});

describe('de bestanden van het veld', () => {
  it('elk bestand houdt zijn eigen editor, dus ook zijn Ongedaan maken', async () => {
    const v = await open(JS_VELD);
    await v.typ('<p>dag</p>');
    const html = v.view();
    await v.klik(/style\.css/);
    expect(v.view()).not.toBe(html);
    await v.klik(/index\.html/);
    expect(v.view()).toBe(html);
    await act(async () => void fireEvent.keyDown(html.contentDOM, { key: 'z', ctrlKey: true }));
    expect(v.code()).toBe('<p>hoi</p>');
  });

  it('een veld zonder JavaScript heeft geen script.js', async () => {
    const v = await open({ initialHtml: '<p>hoi</p>' });
    expect(() => v.knop(/script\.js/)).toThrow();
  });
});

describe('Groter', () => {
  it('sluit met Escape, maar niet als de editor die Escape zelf gebruikte', async () => {
    const v = await open(JS_VELD);
    await v.klik(/Groter/);
    expect(document.body.style.overflow).toBe('hidden');
    const gebruikt = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    gebruikt.preventDefault();
    await act(async () => void window.dispatchEvent(gebruikt));
    v.knop(/Sluiten/);
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(document.activeElement).toBe(v.knop(/Groter/));
    expect(document.body.style.overflow).toBe('');
  });

  it('twee velden geven de pagina pas vrij als ze allebei dicht zijn', async () => {
    const a = await veld(render(<CodeEditor {...JS_VELD} />).container);
    const b = await veld(render(<CodeEditor {...JS_VELD} />).container);
    await a.klik(/Groter/);
    await b.klik(/Groter/);
    await a.klik(/Sluiten/);
    expect(document.body.style.overflow).toBe('hidden');
    await b.klik(/Sluiten/);
    expect(document.body.style.overflow).toBe('');
  });
});

describe('een link in het voorbeeld', () => {
  it('geeft een knop terug naar de eigen pagina', async () => {
    const v = await open({ initialHtml: '<a href="https://example.com">weg</a>' });
    await v.meld({ type: 'eigen' });
    expect(() => v.knop(/Terug naar je pagina/)).toThrow();
    await v.meld({ type: 'verlaten' });
    const weg = v.frame();
    await v.klik(/Terug naar je pagina/);
    expect(v.frame()).not.toBe(weg);
    expect(() => v.knop(/Terug naar je pagina/)).toThrow();
  });
});

describe('de tip en het antwoord in een les-tabblad', () => {
  it('staan op de plek van het voorbeeld, en Run brengt het voorbeeld terug', async () => {
    const hulp = { tip: <p>de tip</p>, antwoord: <p>het antwoord</p>, naam: 'Antwoord' };
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <HulpContext.Provider value={hulp as never}>
          <CodeEditor {...JS_VELD} />
        </HulpContext.Provider>
      </PaneelContext.Provider>,
    );
    const v = await veld(container);
    await v.klik(/^Tip$/);
    expect(screen.getByText('de tip').closest('[hidden]')).toBeNull();
    expect(screen.getByText('het antwoord').closest('[hidden]')).not.toBeNull();
    expect(v.frame().closest('[hidden]')).not.toBeNull();
    await v.klik(/Run/);
    expect(screen.getByText('de tip').closest('[hidden]')).not.toBeNull();
    expect(v.frame().closest('[hidden]')).toBeNull();
  });
});
