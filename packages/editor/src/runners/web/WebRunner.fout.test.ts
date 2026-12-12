// @vitest-environment jsdom
import type { Fout } from '@coderius/shared/components/FoutMelding';
import { afterEach, describe, expect, it } from 'vitest';
import type { RunContext } from '../types';
import { createWebRunner } from './WebRunner';
import { MESSAGE_SOURCE } from './buildDoc';

// De melding boven de editor bij een fout in een website-project. De editor
// bouwt bij elke run (live, onder het typen) een nieuw document. Een timer
// van de vorige pagina die nog afging terwijl de nieuwe laadde, gaf eerst
// zijn fout als de eerste van de nieuwe pagina, met een regel uit de kaart
// van de nieuwe; de echte eerste fout kwam dan niet meer.

const runner = createWebRunner();
afterEach(() => runner.dispose());

let FILES: Record<string, string> = {
  'index.html': '<html><head></head><body>\n<script src="script.js"></script>\n</body></html>',
  'script.js': 'setInterval(() => kapot(), 300);\n',
};

/** Een run, en het token van het document dat hij toont. */
let doc = '';
// Hoe vaak de console leeg ging.
let leeg = 0;
async function draai(meldingen: (Fout | null)[]): Promise<string> {
  const ctx: RunContext = {
    files: FILES,
    entry: 'index.html',
    emit: (ev) => {
      if (ev.kind === 'clear') leeg++;
    },
    setData: (key, value) => {
      if (key === 'srcdoc') doc = value as string;
    },
    meldFout: (f) => meldingen.push(f),
    signal: new AbortController().signal,
  };
  await runner.run(ctx);
  const token = /token: '([^']+)'/.exec(doc)?.[1];
  if (!token) throw new Error('geen token in het document');
  return token;
}

const fout = (token: string) =>
  window.dispatchEvent(
    new MessageEvent('message', {
      data: {
        source: MESSAGE_SOURCE,
        token,
        type: 'fout',
        naam: 'ReferenceError',
        tekst: 'kapot is not defined',
        regel: null,
        bron: null,
        stapel: null,
      },
    }),
  );

describe('een fout van een website-project', () => {
  it('telt alleen van het document dat er nu staat, en de eerste per pagina', async () => {
    await runner.init(() => {});
    const meldingen: (Fout | null)[] = [];
    const eerste = await draai(meldingen);
    FILES = { ...FILES, 'script.js': 'setInterval(() => stuk(), 300);\n' };
    const tweede = await draai(meldingen);
    expect(tweede).not.toBe(eerste);
    meldingen.length = 0;
    fout(eerste);
    expect(meldingen).toEqual([]);
    fout(tweede);
    fout(tweede);
    expect(meldingen).toHaveLength(1);
    expect(meldingen[0]).toMatchObject({ soort: 'ReferenceError' });
  });
});

describe('een ander project', () => {
  // Twee projecten die hetzelfde document bouwen (twee keer het startproject),
  // kregen de fout van het vorige: de runner hield zijn pagina vast.
  it('begint zonder de pagina en de fout van het vorige', async () => {
    await runner.init(() => {});
    const meldingen: (Fout | null)[] = [];
    const token = await draai(meldingen);
    fout(token);
    runner.reset?.();
    meldingen.length = 0;
    expect(await draai(meldingen)).not.toBe(token);
    expect(meldingen).toEqual([null]);
  });
});

describe('een run met hetzelfde document', () => {
  // Typt de leerling in een ander bestand (notities.txt), dan draait de live
  // run, maar is het document hetzelfde. Met een nieuw token was de tekst
  // anders, en laadde het voorbeeld opnieuw: wat de leerling in zijn pagina
  // had ingevuld, was weg.
  it('houdt hetzelfde document, en zet de fout van die pagina terug', async () => {
    await runner.init(() => {});
    const meldingen: (Fout | null)[] = [];
    FILES = { ...FILES, 'notities.txt': 'a' };
    const token = await draai(meldingen);
    const eerst = doc;
    fout(token);
    FILES = { ...FILES, 'notities.txt': 'ab' };
    meldingen.length = 0;
    leeg = 0;
    expect(await draai(meldingen)).toBe(token);
    expect(doc).toBe(eerst);
    // Het voorbeeld laadt niet opnieuw, dus de console blijft staan.
    expect(leeg).toBe(0);
    expect(meldingen.at(-1)).toMatchObject({ soort: 'ReferenceError' });
  });
});
