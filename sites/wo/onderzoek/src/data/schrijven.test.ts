import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars.js';
import begrippen from './begrippen.js';
import { hoofdstukken } from './hoofdstukken.js';

// Het hoofdstuk Wetenschappelijk schrijven (november 2026). De opdrachtgever
// legde de opbouw van het profielwerkstuk vast: acht onderdelen in een vaste
// volgorde. De overzichtspagina noemt ze in een tabel, en elk onderdeel heeft
// een pagina die zegt wat erin hoort en wat niet. Deze test houdt die
// tabel, de pagina's en de sidebar bij elkaar.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const SCHRIJVEN = join(DOCS, 'schrijven');

const lees = (pad: string) => readFileSync(join(DOCS, pad), 'utf8');
const bestaat = (pad: string) =>
  ['.md', '.mdx'].some((ext) => existsSync(join(DOCS, `${pad.split('#')[0]}${ext}`)));

const ONDERDELEN = [
  'Titelpagina',
  'Inhoudsopgave',
  'Inleiding',
  'Achtergrond',
  'Methodologie',
  'Resultaten',
  'Discussie',
  'Conclusie',
];

/** De pagina's die elk één onderdeel uitleggen, met "Wat hoort erin". */
const ONDERDEELPAGINAS = [
  'schrijven/samenvatting',
  'schrijven/inleiding',
  'schrijven/achtergrond',
  'schrijven/methodologie',
  'schrijven/resultaten',
  'schrijven/discussie',
  'schrijven/conclusie',
];

function idsIn(items: unknown[]): string[] {
  return items.flatMap((item) => {
    if (typeof item === 'string') return [item];
    const i = item as { type?: string; id?: string; items?: unknown[] };
    if (i.type === 'doc' && i.id) return [i.id];
    return i.items ? idsIn(i.items) : [];
  });
}

describe('Wetenschappelijk schrijven', () => {
  const opbouw = lees('schrijven/opbouw.mdx');

  it('de overzichtspagina noemt de acht onderdelen in de vaste volgorde, elk met een pagina', () => {
    const rijen = [...opbouw.matchAll(/^\| \[([^\]]+)\]\(site:onderzoek\/([^)]+)\) \|/gm)];
    expect(rijen.map((r) => r[1])).toEqual(ONDERDELEN);
    const kapot = rijen.map((r) => r[2]).filter((pad) => !bestaat(pad));
    expect(kapot).toEqual([]);
  });

  it('de link naar de inhoudsopgave wijst naar een kop die bestaat', () => {
    expect(opbouw).toContain('titelpagina-en-inhoudsopgave#de-inhoudsopgave');
    expect(lees('schrijven/titelpagina-en-inhoudsopgave.md')).toMatch(/^## De inhoudsopgave$/m);
  });

  it('elke onderdeelpagina zegt wat erin hoort en wat er niet in hoort', () => {
    const zonder = ONDERDEELPAGINAS.filter((pad) => {
      const tekst = lees(`${pad}.md`);
      return !/^## Wat hoort erin$/m.test(tekst) || !/^## Wat hoort er niet in$/m.test(tekst);
    });
    expect(zonder).toEqual([]);
  });

  it('elke pagina van het hoofdstuk staat in de sidebar, en elke werkvorm ook', () => {
    const inSidebar = new Set(idsIn(sidebars.materiaalSidebar as unknown[]));
    const paginas = readdirSync(SCHRIJVEN)
      .filter((naam) => /\.mdx?$/.test(naam))
      .map((naam) => `schrijven/${naam.replace(/\.mdx?$/, '')}`);
    expect(paginas.length).toBeGreaterThanOrEqual(21);
    const werkvormen = ['werkvormen/welk-deel', 'werkvormen/skelet-profielwerkstuk'];
    expect([...paginas, ...werkvormen].filter((id) => !inSidebar.has(id))).toEqual([]);
  });

  it('het hoofdstuk staat in de termen-trainer', () => {
    expect(hoofdstukken.some((h) => h.mappen.includes('schrijven'))).toBe(true);
  });

  it('de werkvorm Welk deel? stelt per onderdeel dezelfde vraag als de tabel', () => {
    // Het naamkaartje van een onderdeel is de vraag van de lezer uit de tabel
    // op de overzichtspagina: verandert de tabel, dan het kaartje ook.
    const vragen = new Map(
      [...opbouw.matchAll(/^\| \[([^\]]+)\]\([^)]+\) \| ([^|]+) \|/gm)].map((r) => [
        r[1],
        r[2].trim(),
      ]),
    );
    const kaartjes = [
      ...lees('werkvormen/welk-deel.mdx').matchAll(
        /<strong>([^<]+)<\/strong><span>([^<]+)<\/span>/g,
      ),
    ];
    expect(kaartjes.length).toBe(6);
    const anders = kaartjes
      .filter((k) => vragen.get(k[1]) !== k[2].trim())
      .map((k) => `${k[1]}: ${k[2]} (tabel: ${vragen.get(k[1])})`);
    expect(anders).toEqual([]);
  });

  it('het begrip conclusie wijst naar de pagina van het hoofdstuk', () => {
    expect((begrippen as Record<string, { url: string }>).conclusie.url).toBe(
      '/schrijven/conclusie',
    );
  });

  it('de site schrijft "et al.", nergens "e.a."', () => {
    // De literatuurmatrix en de pagina over auteurvolgorde schreven "e.a.",
    // terwijl Verwijzen naar bronnen "et al." leert (review, november 2026).
    const metEa = readdirSync(DOCS, { recursive: true })
      .map(String)
      .filter((pad) => /\.mdx?$/.test(pad))
      .filter((pad) => /\be\.a\.[\s,)]/.test(lees(pad)));
    expect(metEa).toEqual([]);
  });

  it('geen pagina van het hoofdstuk noemt zijn valkuil "de fout die het vaakst voorkomt"', () => {
    // Vijf pagina's openden zo hun valkuil: vijf keer de vaakste fout, zonder
    // onderbouwing, en het las als een sjabloon.
    const met = readdirSync(SCHRIJVEN).filter((naam) =>
      /de fout die het vaakst voorkomt|de meest gemaakte fout/i.test(
        readFileSync(join(SCHRIJVEN, naam), 'utf8'),
      ),
    );
    expect(met).toEqual([]);
  });

  it('het hoofdstuk noemt de methodologie nooit "de methode"', () => {
    // "Methode" is op de site de manier van gegevens verzamelen (enquête,
    // interview); het hoofdstuk heet Methodologie, ook in een voorbeeld-
    // inhoudsopgave (review, november 2026).
    const bestanden = [
      ...readdirSync(SCHRIJVEN).map((naam) => `schrijven/${naam}`),
      'werkvormen/welk-deel.mdx',
      'werkvormen/skelet-profielwerkstuk.mdx',
    ];
    const fout = bestanden.flatMap((pad) =>
      lees(pad)
        .split('\n')
        .filter((regel) => /^\s*\d+(\.\d+)?\s+Methode\b|\bin (de|je) methode\b/i.test(regel))
        .map((regel) => `${pad}: ${regel.trim().slice(0, 60)}`),
    );
    expect(fout).toEqual([]);
  });

  it('de pagina over hoofd- en deelvragen zet het antwoord op een deelvraag in de conclusie', () => {
    // Daar stond "In je resultaten, per deelvraag", terwijl het hoofdstuk een
    // deelvraag met literatuur in de achtergrond beantwoordt en de conclusie
    // elke deelvraag kort beantwoordt.
    const rij = lees('vragen/hoofd-en-deelvragen.mdx')
      .split('\n')
      .find((regel) => regel.includes('Waar komt het antwoord?'));
    const deelvragen = rij?.split('|')[3] ?? '';
    expect(deelvragen).toContain('conclusie');
    expect(deelvragen).toContain('achtergrond');
  });

  it('een hypothese hoort bij een deelvraag, ook in het begrip', () => {
    const b = (begrippen as Record<string, { kort: string; lang?: string }>).hypothese;
    expect(b.kort).toContain('deelvraag');
    expect(`${b.kort} ${b.lang}`).not.toMatch(/\(deel\)vraag|niet klopt/);
  });

  it('het hoofdstuk geeft geen advies over hoe lang een onderdeel is', () => {
    // Op verzoek van de opdrachtgever (november 2026): de overzichtspagina had
    // een tabel met het deel van de tekst per onderdeel, de verbandpagina een
    // rij Lengte en de samenvatting een aantal woorden. De lengte bepaalt de
    // school.
    const lengte =
      /hoe lang is|\*\*Lengte\*\*|\d+ tot \d+ woorden|een (tiende|vijfde|zesde|twintigste|kwart) van je tekst|deel van de tekst/i;
    const fout = readdirSync(SCHRIJVEN).filter((naam) =>
      lengte.test(readFileSync(join(SCHRIJVEN, naam), 'utf8')),
    );
    expect(fout).toEqual([]);
  });

  it('elke quizvraag wijst een antwoord aan dat bestaat', () => {
    // Een index buiten de opties maakt elke keuze fout, zonder foutmelding.
    const fout = readdirSync(SCHRIJVEN)
      .filter((naam) => naam.endsWith('.mdx'))
      .flatMap((naam) => {
        const tekst = readFileSync(join(SCHRIJVEN, naam), 'utf8');
        return [...tekst.matchAll(/opties:\s*\[([^\]]*)\],\s*juist:\s*(\d+)/g)]
          .filter((m) => Number(m[2]) >= (m[1].match(/'(?:[^'\\]|\\.)*'|"[^"]*"/g) ?? []).length)
          .map((m) => `${naam}: juist ${m[2]}`);
      });
    expect(fout).toEqual([]);
  });
});
