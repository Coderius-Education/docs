import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import begrippen from './begrippen.js';

// Het werkblad Kennisleer op één vel (november 2026): de drie stromingen
// benoemen, vijf personen en een rij begrippen bij hun stroming zetten, en
// twaalf uitspraken koppelen. Deze test houdt de woordenbank, de vakken en de
// antwoorden bij elkaar.

const pad = fileURLToPath(
  new URL('../../docs/werkvormen/kennisleer-op-een-vel.mdx', import.meta.url),
);
const tekst = readFileSync(pad, 'utf8');
const [werkblad, antwoorden] = tekst.split('## Vastgelopen?');

const woordenbank = (soort: string) =>
  (werkblad.match(new RegExp(`\\*${soort}:\\*([^.]+)\\.`))?.[1] ?? '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);

const uitspraken = [...werkblad.matchAll(/^\| \*\*(\d+)\.\*\* ([^|]+) \|/gm)].map((m) => ({
  nr: Number(m[1]),
  zin: m[2].trim(),
}));

describe('Kennisleer op één vel', () => {
  it('de woordenbank noemt de drie stromingen en de vijf personen', () => {
    expect(woordenbank('Stromingen').sort()).toEqual(['empirisme', 'rationalisme', 'scepticisme']);
    expect(woordenbank('Personen').sort()).toEqual([
      'Aristoteles',
      'Descartes',
      'Hume',
      'Locke',
      'Plato',
    ]);
  });

  it('elk begrip uit de woordenbank is een begrip van de site', () => {
    // Zo heet het op het blad zoals in de termenlijst: "tabula rasa", niet
    // "tabula rosa"; "begripsrealisme", de opvatting.
    // Een begrip telt bij zijn term of zijn id: "objectief" is het id van
    // de term Objectieve kennis.
    const bekend = Object.entries(begrippen as Record<string, { term: string }>).flatMap(
      ([id, b]) => [id, b.term.toLowerCase()],
    );
    const onbekend = woordenbank('Begrippen').filter(
      (w) => !bekend.includes(w.replace(/ /g, '-')) && !bekend.includes(w),
    );
    expect(woordenbank('Begrippen').length).toBeGreaterThanOrEqual(12);
    expect(onbekend).toEqual([]);
  });

  it('elk woord uit de woordenbank komt terug in de antwoorden van de uitspraken', () => {
    const stap4 = antwoorden.slice(antwoorden.indexOf('**Stap 4.**')).toLowerCase();
    const alle = [
      ...woordenbank('Stromingen'),
      ...woordenbank('Personen'),
      ...woordenbank('Begrippen'),
    ];
    expect(alle.filter((w) => !stap4.includes(w.toLowerCase()))).toEqual([]);
  });

  it('elke uitspraak heeft één antwoord, en staat maar één keer op de pagina', () => {
    expect(uitspraken.map((u) => u.nr)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    const rijen = [...antwoorden.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
    expect(rijen).toEqual(uitspraken.map((u) => u.nr));
    const dubbel = uitspraken.filter((u) => tekst.split(u.zin).length - 1 > 1);
    expect(dubbel).toEqual([]);
  });

  it('een uitspraak in eigen woorden staat niet tussen aanhalingstekens', () => {
    expect(uitspraken.filter((u) => /["“”]/.test(u.zin))).toEqual([]);
  });

  it('elke persoon en elk begrip uit stap 2 en 3 staat in de woordenbank', () => {
    const vakken = [...werkblad.matchAll(/^\| \*\*([^*]+)\*\* \|/gm)].map((m) => m[1]);
    const bank = [...woordenbank('Personen'), ...woordenbank('Begrippen')].map((w) =>
      w.toLowerCase(),
    );
    expect(vakken.length).toBe(11);
    expect(vakken.filter((v) => !bank.includes(v.toLowerCase()))).toEqual([]);
  });
});
