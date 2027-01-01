import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// De pagina Er gaat iets mis (src/pages/hulp.mdx) citeert foutmeldingen, met
// eronder de code die hem geeft en de code die klopt. Een melding die niet
// klopt, stuurt een leerling de verkeerde kant op: deze test draait elk
// voorbeeld. Node en Chromium hebben dezelfde JavaScript (V8), dus dezelfde
// meldingen; de voorbeelden zijn ook in het oefenveld nagespeeld.

const pagina = readFileSync(
  join(process.cwd(), 'sites/informatica/web/src/pages/hulp.mdx'),
  'utf8',
);

/** De id's van de pagina waar de voorbeelden van uitgaan. */
const htmlBlok = /```html\n([\s\S]*?)```/.exec(pagina)?.[1] ?? '';
const IDS = [...htmlBlok.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);

interface Voorbeeld {
  /** De melding in het blok erboven, of null onder Geen melding. */
  melding: string | null;
  fout: string;
  goed: string;
}

/** Elk blok met een FOUT- en een GOED-helft, met de melding die erboven staat. */
function voorbeelden(tekst: string): Voorbeeld[] {
  const uit: Voorbeeld[] = [];
  let melding: string | null = null;
  for (const blok of tekst.matchAll(/```(\w*)[^\n]*\n([\s\S]*?)```/g)) {
    const [, taal, inhoud] = blok;
    if (taal === '') {
      melding = inhoud.trim();
      continue;
    }
    if (taal !== 'js' || !inhoud.includes('// GOED')) continue;
    const [fout, goed] = inhoud.split(/^\/\/ GOED.*$/m);
    uit.push({ melding, fout: fout.replace(/^\/\/ FOUT.*$/m, ''), goed });
    melding = null;
  }
  return uit;
}

/**
 * Draait code zoals in het oefenveld: met een pagina waar de id's van het
 * voorbeeld op staan, en een console. Geeft de melding zoals het veld hem
 * toont ("TypeError: …"), of null als de code zonder fout draait.
 */
function draai(code: string): string | null {
  const element = () => ({ textContent: '', value: '', style: {}, addEventListener() {} });
  const document = {
    getElementById: (id: string) => (IDS.includes(id) ? element() : null),
  };
  try {
    vm.runInNewContext(code, { document, console: { log() {} } });
  } catch (e) {
    const fout = e as Error;
    return `${fout.name}: ${fout.message}`;
  }
  return null;
}

const metMelding = pagina.slice(
  pagina.indexOf('## Foutmeldingen'),
  pagina.indexOf('## Geen melding'),
);
const zonderMelding = pagina.slice(pagina.indexOf('## Geen melding'));

describe('de foutmeldingen op de pagina Er gaat iets mis', () => {
  it('de voorbeelden gaan uit van een pagina met id’s', () => {
    expect(IDS).toEqual(['titel', 'bericht', 'knop']);
  });

  const lijst = voorbeelden(metMelding);

  it('elke soort heeft voorbeelden, elk met een melding erboven', () => {
    expect(lijst.length).toBeGreaterThanOrEqual(9);
    for (const v of lijst) expect(v.melding, v.fout).toMatch(/^[A-Z]\w+Error: \S/);
    for (const soort of ['SyntaxError', 'ReferenceError', 'TypeError']) {
      expect(lijst.filter((v) => v.melding?.startsWith(`${soort}:`)).length).toBeGreaterThanOrEqual(
        3,
      );
    }
  });

  it.each(lijst.map((v) => [v.melding, v] as const))('%s', (_melding, v) => {
    expect(draai(v.fout)).toBe(v.melding);
    expect(draai(v.goed)).toBeNull();
  });

  it('een voorbeeld staat onder de soort van zijn melding', () => {
    for (const soort of ['SyntaxError', 'ReferenceError', 'TypeError']) {
      const begin = metMelding.indexOf(`### ${soort} `);
      const eind = metMelding.indexOf('\n### ', begin + 1);
      const deel = metMelding.slice(begin, eind < 0 ? undefined : eind);
      for (const v of voorbeelden(deel)) expect(v.melding).toMatch(new RegExp(`^${soort}: `));
    }
  });
});

describe('de fouten zonder melding', () => {
  const lijst = voorbeelden(zonderMelding);

  it('er zijn er een paar, zonder melding erboven', () => {
    expect(lijst.length).toBeGreaterThanOrEqual(3);
    for (const v of lijst) expect(v.melding).toBeNull();
  });

  // De pagina belooft dat deze code geen melding geeft. Geeft hij er toch
  // een, dan hoort het voorbeeld onder Foutmeldingen.
  it.each(lijst.map((v) => [v.fout.trim().split('\n').pop(), v] as const))(
    'geen melding bij: %s',
    (_regel, v) => {
      expect(draai(v.fout)).toBeNull();
      expect(draai(v.goed)).toBeNull();
    },
  );
});
