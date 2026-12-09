import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leesLeerdoelen, projectenOpNiveau } from '@coderius/shared/leerdoelen';
import { describe, expect, it } from 'vitest';
import leerdoelenJson from '../leerdoelen.json';
import { routePaginas, projecten as routeProjecten } from './ml-route';

// Niveau 2 van Algoritmiek is een papieren tentamen. src/leerdoelen.json legt
// vast wat erin komt, zoals het tentamenblad van de docent het zegt: zeven
// manieren om een algoritme te kennen, zes algoritmes waarvoor ze alle zeven
// gelden, en per speciaal geval de eerste twee manieren plus wat dat geval
// eigen heeft. De pagina /leerdoelen/niveau-2 zet bij elke manier de les waar
// je hem oefent. Die les zoekt de plugin pas bij het bouwen; deze test doet
// het eerder, met de docs van de cursus zoals Docusaurus ze een id geeft.

const require = createRequire(import.meta.url);
const plugin = require('@coderius/shared/plugins/leerdoelen');
const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));

/**
 * De docs zoals Docusaurus ze ziet: het id is het pad zonder extensie, mét het
 * cijferprefix van het bestand ("binair-zoeken/03-stellingen"); de mappen van
 * deze cursus hebben geen prefix.
 */
function docs(
  map = DOCS,
): { id: string; title: string; permalink: string; sidebarPosition?: number }[] {
  return readdirSync(map, { withFileTypes: true }).flatMap((e) => {
    const pad = join(map, e.name);
    if (e.isDirectory()) return docs(pad);
    if (!/\.mdx?$/.test(e.name)) return [];
    const id = relative(DOCS, pad).replace(/\.mdx?$/, '');
    const tekst = readFileSync(pad, 'utf8');
    const positie = tekst.match(/^sidebar_position:\s*(\d+)/m)?.[1];
    return [
      {
        id,
        title: tekst.match(/^# (.*)$/m)?.[1] ?? id,
        permalink: `/algoritmes/docs/${id}`,
        sidebarPosition: positie ? Number(positie) : undefined,
      },
    ];
  });
}

const leerdoelen = leesLeerdoelen(leerdoelenJson);

describe('leerdoelen van Algoritmiek: het tentamen van niveau 2', () => {
  it('kent de zeven manieren uit het tentamenblad, in die volgorde', () => {
    expect(leerdoelen.tentamen?.manieren.map((m) => m.label)).toEqual([
      'Begrijpen',
      'Stellingen',
      'Aanvullen',
      'Debuggen',
      'Programmeren, algoritme genoemd',
      'Programmeren, algoritme niet genoemd',
      'Programmeren met een aanpassing',
    ]);
  });

  it('vraagt alle zeven manieren bij de zes zoek- en sorteeralgoritmes', () => {
    const alle = leerdoelen.tentamen?.manieren.map((m) => m.id);
    const rijen = leerdoelen.concepten.filter((c) => c.onderwerp === 'zoeken-en-sorteren');
    expect(rijen.map((c) => c.concept)).toEqual([
      'Lineair zoeken',
      'Vind het maximum',
      'Max én min in één pass',
      'Binair zoeken',
      'Selection sort',
      'Bubble sort',
    ]);
    for (const c of rijen) expect(c.manieren, c.id).toEqual(alle);
  });

  it('vraagt bij een speciaal geval begrijpen en stellingen, plus wat dat geval eigen heeft', () => {
    const speciaal = ['big-o', 'dijkstra', 'minimax', 'knapsack', 'cfg', 'hanoi', 'pagerank'];
    const eigen = Object.fromEntries(
      speciaal.map((o) => [
        o,
        leerdoelen.concepten.filter((c) => c.onderwerp === o && !c.manieren?.length).length,
      ]),
    );
    // Big-O en context-vrije grammatica hebben er twee, PageRank geen.
    expect(eigen).toEqual({
      'big-o': 2,
      dijkstra: 1,
      minimax: 1,
      knapsack: 1,
      cfg: 2,
      hanoi: 1,
      pagerank: 0,
    });
    for (const o of speciaal) {
      const algoritme = leerdoelen.concepten.find((c) => c.id === o);
      expect(algoritme?.manieren, o).toEqual(['begrijpen', 'stellingen']);
    }
  });

  it('noemt de twaalf Python-concepten, en een fout in code vinden', () => {
    const opTentamen = leerdoelen.concepten.filter(
      (c) => c.onderwerp === 'python' && c.niveau['2'] !== null,
    );
    expect(opTentamen.map((c) => c.id)).toEqual([
      'f-strings',
      'variabelen',
      'if-elif-else',
      'and-or',
      'for-loop',
      'continue',
      'break',
      'while-loop',
      'functies',
      'parameters',
      'lijsten',
      'dictionaries',
      'fout-in-code',
    ]);
  });

  it('vindt bij elke manier en elk speciaal geval een les die bestaat', () => {
    // Zonder les stopt de build; zo zie je het al bij pnpm test.
    const gekoppeld = plugin.koppelLessen(leerdoelen, docs());
    for (const c of gekoppeld.concepten) {
      expect(Object.keys(c.oefenen ?? {}), c.id).toEqual(c.manieren?.length ? c.manieren : []);
    }
    const binair = gekoppeld.concepten.find((c: { id: string }) => c.id === 'binair-zoeken');
    expect(binair.oefenen.aanvullen.id).toBe('binair-zoeken/bouwen/04-grenzen');
    expect(binair.oefenen.stellingen.id).toBe('binair-zoeken/03-stellingen');
  });

  it('linkt de Python-concepten naar een les van de python-cursus die bestaat', () => {
    const python = fileURLToPath(new URL('../../../python/docs/', import.meta.url));
    const routes = new Set(
      (function lijst(map: string): string[] {
        return readdirSync(map, { withFileTypes: true }).flatMap((e) =>
          e.isDirectory()
            ? lijst(join(map, e.name))
            : /\.mdx?$/.test(e.name)
              ? [
                  relative(python, join(map, e.name))
                    .replace(/\.mdx?$/, '')
                    .split('/')
                    .map((deel) => deel.replace(/^\d+-/, ''))
                    .join('/'),
                ]
              : [],
        );
      })(python),
    );
    const fout = leerdoelen.concepten
      .flatMap((c) => c.lessen ?? [])
      .filter((l) => l.id.startsWith('site:python/docs/'))
      .map((l) => l.id.replace('site:python/docs/', ''))
      .filter((r) => !routes.has(r));
    expect(fout).toEqual([]);
  });
});

// Niveau 1 zijn de projecten van CS50 AI (december 2026). Iedereen maakt
// Shopping en Tic-Tac-Toe: het ene leert uit voorbeelden, het andere rekent
// alle zetten vooruit. Voor gevorderd maak je er twee bij uit PageRank, Nim,
// Degrees en Traffic; Traffic telt voor twee. De leerdoelen zijn de concepten
// van die projecten, en elke rij wijst naar de les waar je het oefent.
//
// Eerst waren de oefenprojecten van fase A tot en met F zelf leerdoelen
// (achttien rijen: een chatbot, een dobbelsteen, een muis in een gang), met
// daarnaast vijftien rijen Python uit die fases en één rij "Drie van de
// projecten van CS50 AI". Waar een leerling op beoordeeld wordt, was zo één
// rij van de 46. De fases zijn de weg naar een project, geen doel.
describe('leerdoelen van Algoritmiek: de projecten van CS50 AI op niveau 1', () => {
  const opNiveau1 = leerdoelen.concepten.filter((c) => c.niveau['1'] != null);
  const rij = (id: string) => leerdoelen.concepten.find((c) => c.id === id);
  const projecten = projectenOpNiveau(leerdoelen, '1');
  const alleProjecten = [...(projecten?.basis ?? []), ...(projecten?.gevorderd?.projecten ?? [])];
  const tekst = (id: string) => {
    const pad = ['.mdx', '.md'].map((e) => join(DOCS, id + e)).find((p) => existsSync(p));
    return readFileSync(pad as string, 'utf8');
  };

  it('iedereen maakt Shopping en Tic-Tac-Toe', () => {
    expect(projecten?.basis.map((p) => p.onderwerp.label)).toEqual(['Shopping', 'Tic-Tac-Toe']);
  });

  it('voor gevorderd maak je er twee bij, en Traffic telt voor twee', () => {
    expect(projecten?.gevorderd?.aantal).toBe(2);
    expect(projecten?.gevorderd?.projecten.map((p) => [p.onderwerp.label, p.dubbel])).toEqual([
      ['PageRank', false],
      ['Nim', false],
      ['Degrees', false],
      ['Traffic', true],
    ]);
    // De lessen van de fases zijn hulp, geen leerdoel: het overzicht en de
    // pagina van het niveau zeggen dat met deze woorden.
    expect(projecten?.hulp).toBe('de lessen van fase A tot en met F en het hoofdstuk minimax');
    // Niveau 1 heeft geen expert: Traffic telt voor twee in plaats daarvan.
    expect(opNiveau1.map((c) => c.niveau['1'])).not.toContain('expert');
  });

  it('heeft op niveau 1 alleen Python en de zes projecten', () => {
    expect([...new Set(opNiveau1.map((c) => c.onderwerp))]).toEqual([
      'python',
      'shopping',
      'tic-tac-toe',
      'project-pagerank',
      'nim',
      'degrees',
      'traffic',
    ]);
    expect(projecten?.overig.map((o) => o.onderwerp.id)).toEqual(['python']);
  });

  it('elk project heeft vier tot zes concepten, elk met een les', () => {
    for (const p of alleProjecten) {
      expect(p.concepten.length, p.onderwerp.label).toBeGreaterThanOrEqual(4);
      expect(p.concepten.length, p.onderwerp.label).toBeLessThanOrEqual(6);
      for (const c of p.concepten) expect(c.lessen?.length, c.id).toBeGreaterThan(0);
    }
  });

  it('de oefenprojecten van de route zijn geen leerdoel meer', () => {
    // Een chatbot of een dobbelsteen is de weg naar een project. Fase A hoort
    // bij geen project en is nergens de les van een rij.
    const concepten = opNiveau1.map((c) => c.concept).join('\n');
    for (const woord of ['chatbot', 'spamfilter', 'dobbelsteen', 'muis', 'Drie van de projecten']) {
      expect(concepten, woord).not.toContain(woord);
    }
    const lessen = opNiveau1.flatMap((c) => c.lessen ?? []).map((l) => l.id);
    expect(lessen.filter((l) => l.startsWith('ml-regels/'))).toEqual([]);
  });

  it('een project leunt op de opstap van zijn fase: elke rij van de route wijst daar of naar de fase', () => {
    // Shopping hoort bij fase B, PageRank bij C, Nim bij D, Degrees bij E en
    // Traffic bij F; Tic-Tac-Toe bij het hoofdstuk minimax.
    const MAP: Record<string, string[]> = {
      shopping: ['ml-afstand/'],
      'tic-tac-toe': ['minimax/'],
      'project-pagerank': ['ml-kans/', 'pagerank/'],
      nim: ['ml-spellen/'],
      degrees: ['ml-zoeken/'],
      traffic: ['ml-neuronen/'],
    };
    const route = new Set(routePaginas());
    for (const p of alleProjecten) {
      const eigen = p.concepten
        .flatMap((c) => c.lessen ?? [])
        .map((l) => l.id)
        .filter((l) => !l.startsWith('site:'));
      for (const les of eigen) {
        expect(
          MAP[p.onderwerp.id].some((map) => les.startsWith(map)),
          `${p.onderwerp.label}: ${les}`,
        ).toBe(true);
        if (les.startsWith('ml-')) expect(route.has(les), les).toBe(true);
      }
    }
    // Elke opstap ("klaar voor Shopping", "op weg naar Nim") is de les van
    // een rij van zijn project.
    const gedekt = new Set(opNiveau1.flatMap((c) => c.lessen ?? []).map((l) => l.id));
    const opstappen = routeProjecten().filter((p) => /klaar-voor|op-weg-naar/.test(p.id));
    expect(opstappen).toHaveLength(5);
    for (const p of opstappen) {
      expect(
        p.stappen.some((s) => gedekt.has(s)),
        `${p.id} is de les van geen enkele rij`,
      ).toBe(true);
    }
  });

  it('bij elk project staat waar je begint, en die pagina noemt het project van CS50', () => {
    // PageRank en Tic-Tac-Toe leunen op een hoofdstuk van de cursus: daar
    // moet het hoofdstuk het project ergens noemen.
    const hoofdstuk = (id: string) => {
      const map = join(DOCS, id.split('/')[0]);
      return readdirSync(map, { recursive: true })
        .map(String)
        .filter((f) => /\.mdx?$/.test(f))
        .map((f) => readFileSync(join(map, f), 'utf8'))
        .join('\n');
    };
    for (const p of alleProjecten) {
      const start = p.start?.id;
      expect(start, p.onderwerp.label).toBeTruthy();
      const naam = p.onderwerp.label.toLowerCase().replace(/-/g, '');
      const url = new RegExp(`cs50\\.harvard\\.edu/ai/projects/\\d/${naam}`);
      const waar = (start as string).startsWith('ml-')
        ? tekst(start as string)
        : hoofdstuk(start as string);
      expect(waar, `${p.onderwerp.label}: ${start}`).toMatch(url);
    }
  });

  it('de rijen van de projecten staan niet op het tentamen, en de Python die er niet in zit niet op niveau 1', () => {
    for (const p of alleProjecten) {
      for (const c of p.concepten) expect(c.niveau['2'], c.id).toBeNull();
    }
    for (const id of ['f-strings', 'continue', 'break']) {
      expect(rij(id)?.niveau['1'], id).toBeNull();
    }
    // Nim en de kortste weg draaien op een while-loop.
    expect(rij('while-loop')?.niveau['1']).toBe('basis');
  });

  it('Python op niveau 1 is de basis die elk project gebruikt', () => {
    // De Python van één project (een CSV, een klasse, een tuple als sleutel)
    // staat bij dat project.
    const python = opNiveau1.filter((c) => c.onderwerp === 'python');
    expect(python.map((c) => c.niveau['1'])).toEqual(python.map(() => 'basis'));
    expect(python.map((c) => c.id)).toEqual([
      'variabelen',
      'if-elif-else',
      'and-or',
      'for-loop',
      'while-loop',
      'functies',
      'parameters',
      'lijsten',
      'dictionaries',
      'fout-in-code',
    ]);
  });

  it('koppelt elke les van niveau 1 en elk begin van een project aan een les die bestaat', () => {
    const gekoppeld = plugin.koppelLessen(leerdoelen, docs());
    for (const c of gekoppeld.concepten.filter(
      (c: { niveau: Record<string, unknown> }) => c.niveau['1'] != null,
    )) {
      for (const l of c.lessen ?? []) {
        if (l.id.startsWith('site:')) continue;
        expect(l.titel, `${c.id}: ${l.id}`).toBeTruthy();
      }
    }
    expect(Object.keys(gekoppeld.projecten.start)).toHaveLength(6);
    expect(gekoppeld.projecten.start.shopping.titel).toBe('Aan de slag met Shopping');
  });

  it('de routepagina zegt dezelfde regel als de leerdoelen', () => {
    const route = readFileSync(join(DOCS, 'machine-learning.md'), 'utf8').replace(/\s+/g, ' ');
    expect(route).toContain('Shopping en Tic-Tac-Toe maakt iedereen');
    expect(route).toContain('Traffic is het zwaarste en telt voor twee');
    expect(route).not.toMatch(/welke drie kies je zelf/);
  });
});
