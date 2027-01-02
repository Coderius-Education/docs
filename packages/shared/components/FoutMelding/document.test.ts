// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOUT_MELDING, berichten, eigen, voegSamen } from './document';

// Wat web en de Online Editor delen bij het bouwen van het voorbeeld. Of de
// bestanden van de leerling op de goede plek komen, staat bij hun eigen
// buildDoc.ts.

describe('de regel in de console bij een fout', () => {
  const melding = new Function('f', 'm', `return ${FOUT_MELDING};`);

  it('heet in elke browser hetzelfde: met Uncaught en de soort', () => {
    // De lessen citeren "JavaScript fout: Uncaught TypeError: …". Chromium
    // zet "Uncaught" en de soort in de tekst van het event, Firefox en Safari
    // niet; uit de fout zelf is de regel overal gelijk.
    expect(melding(new TypeError('x is null'), 'TypeError: iets anders')).toBe(
      'JavaScript fout: Uncaught TypeError: x is null',
    );
    // Een `throw 'stop'` gooit geen Error: dan de tekst van het event.
    expect(melding('stop', 'Uncaught stop')).toBe('JavaScript fout: Uncaught stop');
    expect(melding(null, 'Script error.')).toBe('JavaScript fout: Script error.');
  });
});

describe('wat de pagina naar de editor stuurt', () => {
  const echt = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  afterEach(() => {
    Object.assign(console, echt);
    vi.restoreAllMocks();
  });
  /** Voert het script uit zoals in het voorbeeld, met een pagina eromheen die luistert. */
  function pagina() {
    const gestuurd: Record<string, unknown>[] = [];
    vi.spyOn(window.parent, 'postMessage').mockImplementation(((d: Record<string, unknown>) => {
      gestuurd.push(d);
    }) as never);
    const meldFout = new Function(
      `${berichten("source: 'proef', veld: 'v1'")}\nreturn meldFout;`,
    )();
    return { gestuurd, meldFout };
  }

  it('console.log met alles wat een leerling erin zet', () => {
    const { gestuurd } = pagina();
    console.log('a', 1, null, undefined, { b: [2] });
    console.warn('pas op');
    const rond: Record<string, unknown> = {};
    rond.zelf = rond;
    console.error(rond);
    Object.assign(console, echt);
    expect(gestuurd).toEqual([
      {
        source: 'proef',
        veld: 'v1',
        type: 'console',
        level: 'log',
        text: 'a 1 null undefined {\n  "b": [\n    2\n  ]\n}',
      },
      { source: 'proef', veld: 'v1', type: 'console', level: 'warn', text: 'pas op' },
      { source: 'proef', veld: 'v1', type: 'console', level: 'error', text: '[object Object]' },
    ]);
  });

  it('een fout met zijn soort, tekst en regel, en iets dat geen fout is als tekst', () => {
    const { gestuurd, meldFout } = pagina();
    meldFout(new TypeError('x is null'), 12, 'about:srcdoc');
    meldFout('stop', 0, null);
    Object.assign(console, echt);
    expect(gestuurd[0]).toMatchObject({
      type: 'fout',
      naam: 'TypeError',
      tekst: 'x is null',
      regel: 12,
      bron: 'about:srcdoc',
      stapel: expect.stringContaining('TypeError'),
    });
    expect(gestuurd[1]).toMatchObject({ naam: null, tekst: 'stop', regel: null, stapel: null });
  });

  it('een afgewezen promise staat in de console én komt als fout', () => {
    const { gestuurd } = pagina();
    const event = Object.assign(new Event('unhandledrejection'), { reason: new RangeError('nee') });
    window.dispatchEvent(event);
    Object.assign(console, echt);
    expect(gestuurd).toContainEqual(
      expect.objectContaining({
        type: 'console',
        text: 'JavaScript fout: Uncaught (in promise) RangeError: nee',
      }),
    );
    expect(gestuurd).toContainEqual(expect.objectContaining({ type: 'fout', naam: 'RangeError' }));
  });
});

describe('voegSamen', () => {
  const html = 'een\n<x>twee\n<y>\ndrie';
  const js = { tekst: 'a\n$&', bestand: 'script.js', regel: 1 };

  it('zet alles op zijn plek en weet van elke regel waar hij vandaan komt', () => {
    const begin = html.indexOf('<y>');
    const uit = voegSamen(html, 'index.html', [
      { begin, eind: begin + 3, door: [js, { tekst: '\n}', bestand: 'script.js', regel: null }] },
      { begin: 0, eind: 0, door: [eigen('kop\n')] },
    ]);
    expect(uit.doc).toBe('kop\neen\n<x>twee\na\n$&\n}\ndrie');
    expect(uit.doc.split('\n').map((_, i) => uit.plek(i + 1))).toEqual([
      null,
      { bestand: 'index.html', regel: 1 },
      { bestand: 'index.html', regel: 2 },
      { bestand: 'script.js', regel: 1 },
      { bestand: 'script.js', regel: 2 },
      { bestand: 'script.js', regel: null },
      { bestand: 'index.html', regel: 4 },
    ]);
    expect(uit.plek(99)).toBeNull();
  });

  it('bij dezelfde plek gaat een invoeging voor een vervanging', () => {
    const uit = voegSamen('<a>b', 'index.html', [
      { begin: 0, eind: 3, door: [eigen('1')] },
      { begin: 0, eind: 0, door: [eigen('0')] },
    ]);
    expect(uit.doc).toBe('01b');
  });
});
