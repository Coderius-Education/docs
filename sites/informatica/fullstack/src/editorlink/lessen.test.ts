import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteDir } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';
import { getoond, projectenPerLes, reeksen } from './projecten';

// Wat een link meeneemt, op de echte lessen. Een review vond twee fouten die
// de tests met verzonnen lessen niet zagen: berichten.html bleef in elke link
// het eerste stukje (een for-lus van vijf regels), en een script kreeg main.py
// met de reparatie die de les pas na het script laat maken.

const DOCS = join(process.cwd(), siteDir('fullstack'), 'docs');
const projecten = projectenPerLes(DOCS, sidebars as never);
const lees = (id: string) => {
  for (const ext of ['mdx', 'md']) {
    try {
      return readFileSync(join(DOCS, `${id}.${ext}`), 'utf8');
    } catch {}
  }
  return '';
};
const script = (les: string, pad: string) => {
  const s = projecten.get(les)?.scripts.find((x) => x.pad === pad);
  if (!s) throw new Error(`geen script ${pad} in ${les}`);
  return s;
};

describe('de stand van een les', () => {
  it('is gelijk aan elk uitklapblok Zo ziet je … er nu uit van die les', () => {
    const fout: string[] = [];
    for (const id of reeksen(sidebars as never).flat()) {
      for (const b of getoond(lees(id)).filter((x) => x.stand)) {
        if (projecten.get(id)?.na[b.pad] !== b.code) fout.push(`${id}: ${b.pad}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('elk stuk van een script past ergens, zoals in draai.py', () => {
    const fout = [...projecten].flatMap(([id, p]) => p.nietIngevoegd.map((x) => `${id}: ${x}`));
    expect(fout).toEqual([]);
  });

  it('een script krijgt de stukken die de les erbij of ervoor in de plaats zet', () => {
    const na = (id: string) => projecten.get(id)?.na ?? {};
    expect(na('veiligheid/toegang/controle')['test_verwijderen.py']).toContain(
      'Sara verwijdert haar eigen bericht',
    );
    // server-weet zet ?naam=Sara erin en haalt het er aan het eind weer uit.
    const weet = na('veiligheid/toegang/server-weet')['test_verwijderen.py'];
    expect(weet).toContain('Sara verwijdert haar eigen bericht');
    expect(weet).not.toContain('?naam=Sara');
    expect(na('veiligheid/dos/te-veel')['test_verzoeken.py']).toContain('print(antwoord.json())');
  });

  it('een stuk van een template vervangt niet het hele document', () => {
    const berichten = projecten.get('FastAPI/berichten-tonen/detailpagina')?.na[
      'templates/berichten.html'
    ];
    expect(berichten).toMatch(/^<!DOCTYPE html>/);
    expect(berichten).toContain('href="/bericht/');
  });

  it('een script heet zoals de zin zegt: Maak `bekijk_db.py`, naast `test_db.py`', () => {
    const na = projecten.get('FastAPI/sqlitedict/bekijken')?.na ?? {};
    expect(na['bekijk_db.py']).toContain('len(');
    expect(na['test_db.py']).not.toContain('len(');
  });
});

describe('main.py naast een script', () => {
  it('is de stand op de plek van het script, zonder de reparatie die later komt', () => {
    // De les laat eerst de zwakheid zien, en repareert hem daarna.
    const zoek = script('veiligheid/xss/url', 'zoek.py').files['main.py'];
    expect(zoek).toContain('async def zoek');
    expect(zoek).not.toContain('escape(term)');
    expect(script('veiligheid/invoer/inhoud', 'spaties.py').files['main.py']).not.toContain(
      'strip()',
    );
    const dicht = script('veiligheid/zichtbaar/uitzetten', 'dicht.py').files['main.py'];
    expect(dicht).toContain('docs_url=None');
    expect(dicht).toContain('"/sessies"');
  });

  it('is main.py van na de les als het groene blok van het script direct volgt', () => {
    // CI legt dat blok naast main.py van na de les. In pogingen krijgen
    // /registreer en /wijzig hun limiet alleen in woorden.
    const fout: string[] = [];
    let geteld = 0;
    for (const id of reeksen(sidebars as never).flat()) {
      const na = projecten.get(id)?.na['main.py'];
      for (const b of getoond(lees(id)).filter((x) => x.direct && !x.soort)) {
        geteld++;
        if (script(id, b.pad).files['main.py'] !== na) fout.push(`${id}: ${b.pad}`);
      }
    }
    expect(fout).toEqual([]);
    expect(geteld).toBeGreaterThan(10);
    const pogingen = script('veiligheid/wachtwoorden/pogingen', 'pogingen.py').files['main.py'];
    expect(pogingen).toMatch(/@app\.post\("\/wijzig"\)\n@limiter\.limit/);
  });

  it('heeft wat de les voor het script veranderde', () => {
    expect(script('veiligheid/invoer/grenzen', 'groot.py').files['main.py']).toContain(
      'max_length',
    );
  });
});
