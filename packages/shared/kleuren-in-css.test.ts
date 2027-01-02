import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// In januari 2027 was op elke site tekst slecht te lezen: grijze bijtekst op
// 3,6:1 en 2,0:1, witte letters op de lichte cursuskleur van donker (de
// knoppen van het Python-veld, 1,9:1) en op felgroen (de startknop van play,
// 2,2:1), en rode tekst op 3,7:1. Deze test leest de CSS van alle sites en
// keurt af wat zonder browser te zien is. WCAG vraagt 4,5:1.

const require = createRequire(import.meta.url);
const { contrast } = require('./huisstijl/kleur') as {
  contrast: (a: string, b: string) => number;
};
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const OVERSLAAN = new Set(['node_modules', 'build', '.docusaurus', '.svelte-kit', 'static']);
function bestanden(dir: string, eind: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (OVERSLAAN.has(e.name) || e.name === '__fixtures__') return [];
    const pad = join(dir, e.name);
    return e.isDirectory() ? bestanden(pad, eind) : eind.test(e.name) ? [pad] : [];
  });
}
const alle = (eind: RegExp) => ['packages', 'sites'].flatMap((d) => bestanden(join(ROOT, d), eind));
const zonderCommentaar = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');

interface Regel {
  waar: string;
  sel: string;
  body: string;
  stijl: Record<string, string>;
}
function regelsVan(css: string, waar: string): Regel[] {
  return [...zonderCommentaar(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    waar,
    sel: sel.trim().replace(/\s+/g, ' '),
    body,
    stijl: Object.fromEntries(
      [...body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1], m[2].trim()]),
    ),
  }));
}
const CSS = alle(/\.css$/).map((pad) => ({
  pad: relative(ROOT, pad),
  css: readFileSync(pad, 'utf8'),
}));
const REGELS = CSS.flatMap(({ pad, css }) => regelsVan(css, pad));

/** Een vaste kleur als #rrggbb; anders (een variabele, doorzichtig) niets. */
function vast(kleur: string | undefined): string | undefined {
  const k = kleur?.toLowerCase();
  if (k === 'white') return '#ffffff';
  if (k === 'black') return '#000000';
  if (/^#[0-9a-f]{3}$/.test(k ?? '')) return k?.replace(/[^#]/g, '$&$&');
  return /^#[0-9a-f]{6}$/.test(k ?? '') ? k : undefined;
}

const isWit = (k = '') => vast(k) === '#ffffff' || /^rgba?\(\s*255[,\s]+255[,\s]+255/.test(k);
/** Geen eigen vlak: geen achtergrond, doorzichtig, of wit met doorzicht. */
const geenVlak = (k = 'none') => /^(none|transparent)$/.test(k) || /^rgba?\(.*[,/]/.test(k);

const FOUTEN: Record<string, (r: Regel) => boolean> = {
  // emphasis-600 en lager zijn voor randen en lijnen.
  // Een uitgeschakelde knop mag vaag zijn.
  'grijs dat te licht is voor tekst: gebruik --coderius-tekst-zacht': ({ sel, stijl }) =>
    !/:disabled$/.test(sel) && /--ifm-color-(emphasis|gray)-[1-6]00/.test(stijl.color ?? ''),
  // De kleuren van Infima zijn voor vlakken; *-contrast-foreground hoort bij
  // zijn eigen achtergrond en mag.
  'een kleur voor vlakken als tekst: gebruik --coderius-tekst-fout, -goed of -let-op': ({
    stijl,
  }) => /--ifm-color-(danger|success|warning|info)(?!-contrast)/.test(stijl.color ?? ''),
  'vaste kleuren onder 4,5:1': ({ stijl }) => {
    const [tekst, vlak] = [vast(stijl.color), vast(stijl['background-color'] ?? stijl.background)];
    return !!tekst && !!vlak && contrast(tekst, vlak) < 4.5;
  },
  'wit op een vlak dat niet bekend is: gebruik --coderius-on-primary': ({ stijl }) =>
    /--ifm-color-white/.test(stijl.color ?? '') ||
    (isWit(stijl.color) && geenVlak(stijl['background-color'] ?? stijl.background)),
};

/** Wit zonder vlak in dezelfde regel, waar het vlak ergens anders vaststaat. */
const MAG: Record<string, string> = {
  'packages/checker/src/Checker/PhotoStrip.module.css .speel': 'zwart vlak van 60% op een foto',
  'packages/editor/src/runners/fastapi/styles.module.css .status':
    'het vlak komt uit .goed, .verder of .fout',
  'packages/shared/components/LesTabs/styles.module.css .paneel [data-vergroot-vak]::after':
    'zwart vlak van 65% op een plaatje',
  'sites/informatica/play/src/components/CodeRunner/SpelConsole.module.css .knop:hover, .knop:focus-visible':
    'het donkere vlak staat in .knop',
  'sites/informatica/web/src/components/CodeEditor/CodeEditor.module.css .consoleToggle:hover':
    'op de donkere balk van de console',
};

function keur(regels: Regel[]): string[] {
  return regels.flatMap((r) =>
    Object.entries(FOUTEN)
      .filter(([, fout]) => fout(r))
      .filter(() => !(`${r.waar} ${r.sel}` in MAG))
      .map(([naam]) => `${r.waar} ${r.sel}: ${naam}`),
  );
}

describe('tekst in de CSS is te lezen', () => {
  it('geen regel heeft een tekstkleur die te zwak is', () => {
    expect(REGELS.length).toBeGreaterThan(1500);
    expect(keur(REGELS)).toEqual([]);
  });

  it.each([
    ['.status { color: var(--ifm-color-emphasis-600); }', 'grijs'],
    ['.runButton { color: #fff; background: #27c93f; }', 'vaste kleuren'],
    ['.resetButton { color: rgba(255, 255, 255, 0.8); background: transparent; }', 'wit'],
    ['.runButton { color: #fff; background: rgba(255, 255, 255, 0.2); }', 'wit'],
    ['.knop { color: var(--ifm-color-white, #fff); }', 'wit'],
    ['.fout { color: var(--ifm-color-danger); }', 'een kleur voor vlakken'],
  ])('keurt af wat er eerst stond: %s', (css, soort) => {
    expect(keur(regelsVan(css, 'x.css')).join()).toContain(`: ${soort}`);
  });

  it('elke uitzondering bestaat nog', () => {
    const sleutels = new Set(REGELS.map((r) => `${r.waar} ${r.sel}`));
    expect(Object.keys(MAG).filter((k) => !sleutels.has(k))).toEqual([]);
  });

  it('een stijl in JSX zet geen witte tekst', () => {
    const fout = alle(/\.(tsx|jsx|js)$/)
      .filter((f) => !/\.test\.\w+$/.test(f))
      .filter((f) => /\bcolor:[^,\n]*['"](#fff|#ffffff|white)['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f));
    expect(fout).toEqual([]);
  });
});

describe('de gedeelde kleuren voor tekst', () => {
  const eigen = regelsVan(readFileSync(join(ROOT, 'packages/shared/css/custom.css'), 'utf8'), '');
  const schaal = regelsVan(
    readFileSync(join(ROOT, 'packages/shared/css/huisstijl.css'), 'utf8'),
    '',
  );
  const waarden = (regels: Regel[], donker: boolean): Record<string, string> =>
    Object.assign(
      {},
      ...regels
        .filter(
          (r) => r.sel === `${donker ? 'html[data-theme="dark"]' : ':root'}:not(#\\#):not(#\\#)`,
        )
        .map((r) => r.stijl),
    );
  const licht = { ...waarden(schaal, false), ...waarden(eigen, false) };
  // Infima draait de grijsschaal in donker om: emphasis-600 is daar gray-400.
  const standen = {
    licht: { v: licht, grijs: (n: number) => licht[`--ifm-color-gray-${n}`] },
    donker: {
      v: { ...licht, ...waarden(schaal, true), ...waarden(eigen, true) },
      grijs: (n: number) => licht[`--ifm-color-gray-${1000 - n}`],
    },
  };

  it.each(['licht', 'donker'] as const)('%s: op de pagina en op een grijs vlak 4,5:1', (stand) => {
    const { v, grijs } = standen[stand];
    const zacht = grijs(Number(/emphasis-(\d+)/.exec(v['--coderius-tekst-zacht'])?.[1]));
    const gronden = [v['--ifm-background-color'], v['--ifm-background-surface-color'], grijs(200)];
    for (const grond of gronden) {
      expect(contrast(zacht, grond), `zacht op ${grond}`).toBeGreaterThanOrEqual(4.5);
      for (const naam of ['goed', 'let-op'])
        expect(
          contrast(v[`--coderius-tekst-${naam}`], grond),
          `${naam} op ${grond}`,
        ).toBeGreaterThanOrEqual(4.5);
    }
    // Rood op het grijs van donker is net te zwak; daar staat geen melding.
    for (const grond of gronden.slice(0, 2))
      expect(contrast(v['--coderius-tekst-fout'], grond)).toBeGreaterThanOrEqual(4.5);
  });

  it('een knop heeft de letter van de site', () => {
    // Zonder deze regel gaf de browser elke knop Arial: 138 van de 296
    // knoppen op elf pagina's.
    const regel = eigen.find((r) => r.sel === 'button, input, select, textarea');
    expect(regel?.stijl['font-family']).toBe('inherit');
    // En de regelhoogte van Arial, anders wordt een rij knoppen hoger.
    expect(eigen.find((r) => r.sel === 'button')?.stijl['line-height']).toBe('1.15');
  });

  it('een link in lopende tekst is onderstreept', () => {
    const regel = eigen.find((r) => r.sel.startsWith('main :is(p, li'));
    expect(regel?.sel).toContain('a:is(:not([class]), [class=""])');
    expect(regel?.stijl['--ifm-link-decoration']).toBe('underline');
  });
});

describe('geen dubbele en geen ongebruikte stijlen', () => {
  it('alleen .coderius-alleen-lezer verbergt tekst voor het oog', () => {
    // Zestien onderdelen hadden hun eigen kopie, in vier vormen. Een kop van
    // een les en de stappen van WaarBenJe krijgen de stijl van hun ouder.
    const fout = REGELS.filter((r) => /clip(-path)?\s*:\s*(rect|inset)/.test(r.body))
      .filter((r) => !/kopOpTab|leerdoelTekst|kopOpStap|\.stappen$/.test(r.sel))
      .map((r) => `${r.waar} ${r.sel}`);
    expect(fout).toEqual([
      'packages/shared/css/custom.css .coderius-alleen-lezer:not(#\\#):not(#\\#)',
    ]);
  });

  it('elke klasse van een CSS-module staat in de code ernaast', () => {
    const code = alle(/\.(tsx?|jsx?|mdx?)$/).map((pad) => ({
      pad,
      bron: readFileSync(pad, 'utf8'),
    }));
    const fout = CSS.filter((c) => c.pad.endsWith('.module.css')).flatMap(({ pad, css }) => {
      const map = dirname(join(ROOT, pad));
      // Een bestand ernaast, of een dat de module uit een andere map haalt.
      const elders = `${basename(map)}/${basename(pad)}`;
      const bron = code
        .filter((c) => c.pad.startsWith(`${map}/`) || c.bron.includes(elders))
        .map((c) => c.bron)
        .join('\n');
      const kaal = zonderCommentaar(css)
        .replace(/:global\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '')
        .replace(/\{[^{}]*\}/g, '{}');
      const klassen = new Set([...kaal.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
      return (
        [...klassen]
          .filter((k) => !new RegExp(`(?<![\\w-])${k}(?![\\w-])`).test(bron))
          // styles[`consoleLevel_${soort}`]: het vaste begin staat er wel.
          .filter((k) => ![...bron.matchAll(/`(\w+)\$\{/g)].some((m) => k.startsWith(m[1])))
          .map((k) => `${pad} .${k}`)
      );
    });
    expect(fout).toEqual([]);
  });
});
