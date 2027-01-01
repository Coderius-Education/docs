import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import begrippen from './begrippen.js';

// Het werkblad Kennisleer op één vel (november 2026): de drie stromingen
// benoemen, zes personen en dertien begrippen aan elkaar koppelen met de
// letters uit de woordenbank, zes begrippen uitleggen en dertien uitspraken
// koppelen. Deze test houdt de woordenbank, de vakken en de antwoorden bij
// elkaar.

const pad = fileURLToPath(
  new URL('../../docs/werkvormen/kennisleer-op-een-vel.mdx', import.meta.url),
);
const tekst = readFileSync(pad, 'utf8');
const [werkblad, antwoorden] = tekst.split('## Vastgelopen?');

const lijst = (soort: string) =>
  (werkblad.match(new RegExp(`\\*${soort}:\\*([^.]+)\\.`))?.[1] ?? '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);

/** De begrippen uit de woordenbank: letter → begrip. */
const begripMet = new Map(
  [
    ...(werkblad.match(/\*Begrippen:\*([^\n]+)/)?.[1] ?? '').matchAll(/\*\*([A-Z])\*\* ([^·.,]+)/g),
  ].map((m) => [m[1], m[2].trim()]),
);

const uitspraken = [...werkblad.matchAll(/^\| \*\*(\d+)\.\*\* ([^|]+) \|/gm)].map((m) => ({
  nr: Number(m[1]),
  zin: m[2].trim(),
}));

const stap = (n: number, tot: number) =>
  antwoorden.slice(antwoorden.indexOf(`**Stap ${n}.**`), antwoorden.indexOf(`**Stap ${tot}.**`));

describe('Kennisleer op één vel', () => {
  it('de woordenbank noemt de drie stromingen en de zes personen', () => {
    expect(lijst('Stromingen').sort()).toEqual(['empirisme', 'rationalisme', 'scepticisme']);
    expect(lijst('Personen').sort()).toEqual([
      'Aristoteles',
      'Berkeley',
      'Descartes',
      'Hume',
      'Locke',
      'Plato',
    ]);
  });

  it('elk begrip uit de woordenbank is een begrip van de site, met een eigen letter', () => {
    // Zo heet het op het blad zoals in de termenlijst: "tabula rasa", niet
    // "tabula rosa"; "begripsrealisme", de opvatting. Een begrip telt bij zijn
    // term of zijn id: "objectief" is het id van de term Objectieve kennis.
    const bekend = Object.entries(begrippen as Record<string, { term: string }>).flatMap(
      ([id, b]) => [id, b.term.toLowerCase()],
    );
    const woorden = [...begripMet.values()];
    expect(woorden.length).toBe(13);
    expect(new Set(woorden).size).toBe(13);
    expect(
      woorden.filter((w) => !bekend.includes(w.replace(/ /g, '-')) && !bekend.includes(w)),
    ).toEqual([]);
  });

  it('elke persoon heeft een begrip in de woordenbank, ook Descartes', () => {
    // Bij Descartes paste eerst geen enkel woord, en gaf het antwoord "a
    // priori", terwijl hij juist aan de wiskunde twijfelde (review, november
    // 2026). Elke rij van stap 2 noemt een letter die in de bank staat.
    const rijen = stap(2, 3)
      .split('\n')
      .filter((r) => r.startsWith('- ['));
    expect(rijen.length).toBe(6);
    const zonder = rijen.filter((r) => {
      const letters = r.match(/; ([A-Z](?:, [A-Z])*(?: en [A-Z])?)/)?.[1] ?? '';
      return !letters || letters.split(/, | en /).some((l) => !begripMet.has(l));
    });
    expect(zonder).toEqual([]);
  });

  it('stap 3 zet elke letter bij een stroming', () => {
    const tabel = stap(3, 4);
    const letters = [...tabel.matchAll(/^\| [^|]+ \| ([A-Z, ]+) \|/gm)].flatMap((m) =>
      m[1].split(', ').map((l) => l.trim()),
    );
    expect([...begripMet.keys()].filter((l) => !letters.includes(l))).toEqual([]);
  });

  it('elke uitspraak heeft één antwoord met een letter uit de bank, en staat één keer op de pagina', () => {
    expect(uitspraken.map((u) => u.nr)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
    const rijen = [...stap(5, 99).matchAll(/^\| (\d+) \| ([A-Z]|–) \|/gm)];
    expect(rijen.map((r) => Number(r[1]))).toEqual(uitspraken.map((u) => u.nr));
    expect(rijen.filter((r) => r[2] !== '–' && !begripMet.has(r[2]))).toEqual([]);
    const dubbel = uitspraken.filter((u) => tekst.split(u.zin).length - 1 > 1);
    expect(dubbel).toEqual([]);
  });

  it('bijna elk begrip is het antwoord op een uitspraak', () => {
    // Synthetische uitspraak (L) komt alleen als tweede goed antwoord voor.
    const hoofd = [...stap(5, 99).matchAll(/^\| \d+ \| ([A-Z]) \|/gm)].map((m) => m[1]);
    expect([...begripMet.keys()].filter((l) => !hoofd.includes(l))).toEqual(['L']);
    expect(stap(5, 99)).toMatch(/^\| 4 \| A \| [^|]+ \| L \|/m);
  });

  it('de woordenbank staat op beide kanten, gelijk', () => {
    // Op de achterkant koppelt de leerling met dezelfde letters; zonder de
    // bank daar moest hij het blad steeds omdraaien (november 2026).
    const banken = werkblad.match(/^\*\*Woordenbank\.\*\* .+$/gm) ?? [];
    expect(banken.length).toBe(2);
    expect(banken[1]).toBe(banken[0]);
    const kanten = werkblad.split('nieuwe-pagina');
    expect(kanten.map((k) => k.includes('**Woordenbank.**'))).toEqual([true, true]);
  });

  it('een uitspraak staat niet tussen aanhalingstekens', () => {
    expect(uitspraken.filter((u) => /["“”]/.test(u.zin))).toEqual([]);
  });
});
