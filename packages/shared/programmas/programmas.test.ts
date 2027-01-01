import { describe, expect, it } from 'vitest';
import type { Kast } from '../oefenveld/opslag';
import {
  bestandsnaam,
  leesBestand,
  maakProgrammas,
  naamVanBestand,
  schoneNaam,
} from './programmas';

function mapKast(): Kast & { inhoud: Map<string, unknown> } {
  const inhoud = new Map<string, unknown>();
  return {
    inhoud,
    get: async (k) => inhoud.get(k),
    set: async (k, v) => {
      inhoud.set(k, structuredClone(v));
    },
    del: async (k) => {
      inhoud.delete(k);
    },
  };
}

type Werk = { code: string; modus: string };
const maak = (kast = mapKast()) =>
  maakProgrammas<Werk>({ site: 'play', naam: 'test', delen: ['code', 'modus'], kast });

describe("Mijn programma's", () => {
  it('bewaart onder een naam en geeft het laatst bewaarde eerst', async () => {
    const p = maak();
    await p.bewaar('Vogel', { code: 'a', modus: 'play' }, 1);
    await p.bewaar('Doolhof', { code: 'b', modus: 'pygame' }, 2);
    expect((await p.lijst()).map((x) => x.naam)).toEqual(['Doolhof', 'Vogel']);
  });

  it('dezelfde naam vervangt het oude programma, ook met andere hoofdletters', async () => {
    const p = maak();
    const eerst = await p.bewaar('Vogel', { code: 'a', modus: 'play' }, 1);
    const later = await p.bewaar(' vogel ', { code: 'c', modus: 'play' }, 3);
    const lijst = await p.lijst();
    expect(lijst).toHaveLength(1);
    expect(later.id).toBe(eerst.id);
    expect(lijst[0]).toMatchObject({ naam: 'vogel', werk: { code: 'c' } });
  });

  it('bewaart alleen de delen van het werk', async () => {
    const p = maak();
    const extra = { code: 'a', modus: 'play', geheim: 'x' } as Werk;
    await p.bewaar('Vogel', extra, 1);
    expect((await p.lijst())[0].werk).toEqual({ code: 'a', modus: 'play' });
  });

  it('verwijdert één programma', async () => {
    const p = maak();
    const a = await p.bewaar('A', { code: 'a', modus: 'play' }, 1);
    await p.bewaar('B', { code: 'b', modus: 'play' }, 2);
    await p.verwijder(a.id);
    expect((await p.lijst()).map((x) => x.naam)).toEqual(['B']);
  });

  it('een naam is nodig', async () => {
    await expect(maak().bewaar('   ', { code: 'a', modus: 'play' })).rejects.toThrow();
  });

  it('slaat over wat niet klopt in de database', async () => {
    const kast = mapKast();
    kast.inhoud.set('lijst', {
      versie: 1,
      lijst: [
        { id: '1', naam: 'Goed', werk: { code: 'a', modus: 'play' }, bewaardOp: 1 },
        { id: '2', naam: 'Zonder modus', werk: { code: 'a' }, bewaardOp: 2 },
        'onzin',
      ],
    });
    expect((await maak(kast).lijst()).map((x) => x.naam)).toEqual(['Goed']);
    kast.inhoud.set('lijst', { versie: 99, lijst: [] });
    expect(await maak(kast).lijst()).toEqual([]);
  });
});

describe('een .py-bestand', () => {
  it('heeft een naam die op elke computer kan', () => {
    expect(bestandsnaam('Mijn spel')).toBe('mijn_spel.py');
    expect(bestandsnaam('Şükrü & Zoë!')).toBe('sukru_zoe.py');
    expect(bestandsnaam('   ')).toBe('programma.py');
    expect(naamVanBestand('C:\\school\\vogel_spel.py')).toBe('vogel_spel');
  });

  it('een naam wordt niet te lang en heeft geen dubbele spaties', () => {
    expect(schoneNaam('  a   b  ')).toBe('a b');
    expect(schoneNaam('x'.repeat(100))).toHaveLength(60);
  });

  const bestand = (name: string, tekst: string, size = tekst.length) => ({
    name,
    size,
    text: async () => tekst,
  });

  it('opent een .py-bestand, met Windows-regeleinden als gewone', async () => {
    expect(await leesBestand(bestand('vogel.py', 'print(1)\r\nprint(2)\r\n'))).toEqual({
      naam: 'vogel',
      code: 'print(1)\nprint(2)\n',
    });
  });

  it('weigert een ander bestand, een te groot bestand en iets dat geen tekst is', async () => {
    expect(await leesBestand(bestand('kat.png', ''))).toHaveProperty('fout');
    expect(await leesBestand(bestand('groot.py', '', 300 * 1024))).toHaveProperty('fout');
    expect(await leesBestand(bestand('raar.py', 'a\0b'))).toHaveProperty('fout');
  });
});
