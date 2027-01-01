import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// In januari 2027 stond het frame van de Lego-auto als png van 1,5 MB op een
// plek van 400 pixels breed, en stonden er 38 plaatjes, pdf's en andere
// bestanden in sites/ die niemand gebruikte (9,9 MB). Een leerling haalt zo'n
// plaatje op de wifi van school binnen, en alles in static/ gaat mee in elke
// deploy. Een foto hoort als webp of jpg in de repo: dezelfde foto van het
// frame is dan 29 kB.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const MAX_KB = 450;

// Mappen waarvan de code de bestanden niet bij hun naam noemt.
const OP_NAAM_GEMAAKT: Record<string, string> = {
  'sites/home/src/lib/assets/merk/':
    'de homepage kiest het logo met het id van de cursus (import.meta.glob)',
};

const BEELD = /\.(png|jpe?g|gif|webp|avif)$/i;
const MEDIA = /\.(png|jpe?g|gif|webp|avif|svg|ico|pdf|mp4|webm|mov|mp3|wav|ogg|deb)$/i;
const TEKST = /\.(mdx?|tsx?|jsx?|mjs|cjs|json|css|html|py|svelte|yml|webmanifest)$/i;

// Code van anderen die in de repo staat: groot, en hij noemt geen plaatje van ons.
const GEEN_BRON = /\/static\/(monaco|pyodide|whl)\//;

const bestanden = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  },
)
  .split('\0')
  .filter(Boolean)
  // Een bestand dat net weg is, staat nog in de index.
  .filter((pad) => statSync(join(ROOT, pad), { throwIfNoEntry: false })?.isFile());

const inSites = bestanden.filter((pad) => pad.startsWith('sites/'));
const kB = (pad: string) => Math.round(statSync(join(ROOT, pad)).size / 1000);

describe('plaatjes en andere bestanden in de sites', () => {
  it(`geen plaatje is groter dan ${MAX_KB} kB`, () => {
    const beelden = inSites.filter((pad) => BEELD.test(pad));
    expect(beelden.length).toBeGreaterThan(100);
    const teGroot = beelden
      .filter((pad) => kB(pad) > MAX_KB)
      .map((pad) => `${pad}: ${kB(pad)} kB (maak er een webp of jpg van)`);
    expect(teGroot).toEqual([]);
  });

  it('elke map met een uitzondering bestaat nog', () => {
    for (const map of Object.keys(OP_NAAM_GEMAAKT))
      expect(
        inSites.some((pad) => pad.startsWith(map)),
        map,
      ).toBe(true);
  });

  // Leest elke les en elk bronbestand van de repo: een seconde, en naast de
  // andere tests op een drukke machine langer dan de standaard van vijf.
  it(
    'elk plaatje, elke pdf en elke video wordt ergens bij naam genoemd',
    { timeout: 30_000 },
    () => {
      const dit = 'packages/shared/plaatjes.test.ts';
      // Per bestand en niet over alle tekst tegelijk: een naam die gevonden is,
      // hoeft niet meer gezocht te worden.
      let ongebruikt = inSites
        .filter((pad) => MEDIA.test(pad))
        .filter((pad) => !Object.keys(OP_NAAM_GEMAAKT).some((map) => pad.startsWith(map)));
      for (const pad of bestanden) {
        if (!TEKST.test(pad) || pad === dit || GEEN_BRON.test(pad)) continue;
        const tekst = readFileSync(join(ROOT, pad), 'utf8').replaceAll('%20', ' ');
        ongebruikt = ongebruikt.filter((beeld) => !tekst.includes(basename(beeld)));
      }
      expect(ongebruikt).toEqual([]);
    },
  );
});
