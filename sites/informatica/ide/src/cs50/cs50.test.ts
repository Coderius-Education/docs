import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plan } from '@coderius/shared/wijzigingen';
import { describe, expect, it } from 'vitest';
import { KOP, pasAan, wordtAangepast, zonderAanpassing } from './aanpassing.mjs';
import bestanden from './bestanden.json';
import { CS50_TEMPLATES } from './templates';

// De bestanden van CS50 AI in static/cs50/ (scripts/haal-cs50.mjs). Ze vallen
// onder CC BY-NC-SA 4.0 en zijn op één aanpassing na letterlijk CS50.

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const STATIC = join(SITE, 'static', 'cs50');
const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

function alleBestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    return statSync(pad).isDirectory() ? alleBestanden(pad) : [relative(STATIC, pad)];
  });
}

describe('de bestanden van CS50', () => {
  it('in static/cs50/ staat precies wat bestanden.json noemt, en LEESMIJ.md', () => {
    expect(alleBestanden(STATIC).sort()).toEqual(
      [...bestanden.map((b) => b.pad), 'LEESMIJ.md'].sort(),
    );
  });

  it.each(bestanden.map((b) => [b.pad, b] as const))(
    '%s heeft de sha256 uit bestanden.json',
    (pad, b) => {
      expect(sha256(readFileSync(join(STATIC, pad)))).toBe(b.sha256);
    },
  );

  it.each(bestanden.map((b) => [b.pad, b] as const))(
    '%s is letterlijk CS50, op de afgesproken aanpassing na',
    (pad, b) => {
      const inhoud = readFileSync(join(STATIC, pad));
      expect(Boolean((b as { aangepast?: boolean }).aangepast)).toBe(wordtAangepast(pad));
      const origineel = wordtAangepast(pad)
        ? zonderAanpassing(pad, inhoud.toString('utf8'))
        : inhoud;
      expect(origineel).not.toBeNull();
      expect(sha256(origineel as Buffer | string)).toBe(b.bron.sha256);
    },
  );

  it('alleen pagerank.py en shopping.py zijn aangepast, met de bron bovenaan', () => {
    const aangepast = bestanden.filter((b) => wordtAangepast(b.pad)).map((b) => b.pad);
    expect(aangepast).toEqual(['pagerank/pagerank.py', 'shopping/shopping.py']);
    for (const pad of aangepast) {
      expect(readFileSync(join(STATIC, pad), 'utf8').startsWith(KOP)).toBe(true);
      expect(KOP).toContain('CC BY-NC-SA 4.0');
    }
  });

  it('de aanpassing weigert een main() die anders begint dan verwacht', () => {
    // Een nieuwe versie van CS50 die main() verandert, valt in het script om
    // in plaats van stil een bestand zonder aanpassing te leveren.
    expect(() => pasAan('shopping/shopping.py', 'def main():\n    pass\n')).toThrow('main()');
  });

  it('LEESMIJ.md noemt de bron, de licentie, de dataset en het lettertype', () => {
    const tekst = readFileSync(join(STATIC, 'LEESMIJ.md'), 'utf8');
    for (const woord of ['cs50.harvard.edu/ai', 'CC BY-NC-SA 4.0', 'UCI', 'Apache License 2.0']) {
      expect(tekst).toContain(woord);
    }
  });
});

describe('de startprojecten', () => {
  const opId = Object.fromEntries(CS50_TEMPLATES.map((t) => [t.id, t]));

  it('Tic-Tac-Toe draait in de speler van play, PageRank en Shopping in Python', () => {
    expect(opId['cs50-tictactoe'].runnerId).toBe('play');
    expect(opId['cs50-pagerank'].runnerId).toBe('python');
    expect(opId['cs50-shopping'].runnerId).toBe('python');
  });

  it.each(CS50_TEMPLATES.map((t) => [t.id, t] as const))(
    '%s haalt bestanden op die bestaan, met het startbestand erbij',
    (_id, t) => {
      expect(t.bron).toBeDefined();
      if (!t.bron) return;
      expect(t.bron.paden.length).toBeGreaterThan(1);
      expect(t.bron.paden).toContain(t.entry);
      for (const pad of t.bron.paden) {
        expect(existsSync(join(SITE, 'static', t.bron.map, pad)), pad).toBe(true);
      }
    },
  );

  it('de docentenhandleiding noemt ze, en de pakketten die erbij laden', () => {
    const pagina = readFileSync(join(SITE, 'src', 'pages', 'docenten.mdx'), 'utf8');
    expect(pagina).toContain('### De projecten van CS50 AI');
    for (const t of CS50_TEMPLATES) expect(pagina).toContain(t.name.replace(' (CS50 AI)', ''));
    expect(pagina).toContain('scikit-learn');
    // htmx en location.href werken in een pagina van FastAPI (pagina-script.test.ts).
    expect(pagina).not.toMatch(/verzoeken van htmx|`location\.href = …` in een script/);
  });

  it('de pagina van de IDE biedt ze aan, met de runners die ze nodig hebben', () => {
    const pagina = readFileSync(join(SITE, 'src', 'content', 'homepage.mdx'), 'utf8');
    expect(pagina).toContain('templates={CS50_TEMPLATES}');
    const runners = JSON.parse(/runners=\{(\[[^\]]*\])\}/.exec(pagina)?.[1] ?? '[]');
    for (const t of CS50_TEMPLATES) expect(runners).toContain(t.runnerId);
  });
});

describe('de test met de echte Pyodide in CI', () => {
  // cs50-in-pyodide.test.ts laadt scikit-learn en kost zo tien seconden. Een
  // test die een andere site leest, draait CI bij elke wijziging die geen code
  // is, ook een les van een andere cursus; deze leest alleen de IDE.
  const zwaar = 'sites/informatica/ide/src/cs50/cs50-in-pyodide.test.ts';
  const invoer = (pad: string) => ({
    bestanden: { [pad]: [[1, 1]] as [number, number][] },
    // Wat pnpm geraakt noemt: het package van het bestand.
    geraakt: [pad.split('/').slice(0, 3).join('/')],
    alleMappen: ['sites/informatica/ide', 'sites/informatica/algorithms', 'packages/editor'],
    sites: [
      { id: 'ide', dir: 'sites/informatica/ide' },
      { id: 'algorithms', dir: 'sites/informatica/algorithms' },
    ],
    tests: [
      {
        pad: zwaar,
        tekst: readFileSync(join(SITE, 'src', 'cs50', 'cs50-in-pyodide.test.ts'), 'utf8'),
      },
    ],
  });

  it('draait niet bij een les van een andere cursus', () => {
    const uit = plan(invoer('sites/informatica/algorithms/docs/minimax/01-concept.mdx'));
    expect(uit.vitest.alles).toBe(false);
    expect(uit.vitest.bestanden).not.toContain(zwaar);
  });

  it('draait wel bij een bestand van CS50 of een wheel in de IDE', () => {
    for (const pad of [
      'sites/informatica/ide/static/cs50/shopping/shopping.csv',
      'sites/informatica/ide/package.json',
    ]) {
      expect(plan(invoer(pad)).vitest.bestanden, pad).toContain(zwaar);
    }
  });
});
