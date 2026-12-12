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

const FILES = {
  'index.html': '<html><head></head><body>\n<script src="script.js"></script>\n</body></html>',
  'script.js': 'setInterval(() => kapot(), 300);\n',
};

/** Een run, en het token van het document dat hij toont. */
async function draai(meldingen: (Fout | null)[]): Promise<string> {
  let doc = '';
  const ctx: RunContext = {
    files: FILES,
    entry: 'index.html',
    emit: () => {},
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
