import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alleLesbestanden, siteMappenOpSchijf } from '@coderius/shared/voorkennis';
import { describe, expect, it } from 'vitest';

// HTML die een browser anders leest dan React. De pagina werkt dan, maar React
// gooit hem na het laden weg en bouwt hem opnieuw op (fout #418): hij
// verspringt, en wat de leerling al aanklikte is weg. Tot januari 2027 hadden
// twee van de 1358 pagina's dat, elk met een van deze twee vormen. Het
// meetscript (job `schermen`) ziet elke vorm, maar pas na een build en alleen
// bij een les; deze test zegt meteen op welke regel.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** De regels van een les buiten een codeblok: [nummer, tekst]. */
function buitenCode(bron: string): [number, string][] {
  let hek: string | null = null;
  return bron.split('\n').flatMap((regel, i): [number, string][] => {
    const begin = regel.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (begin) {
      if (hek === null) hek = begin;
      else if (begin.startsWith(hek)) hek = null;
      return [];
    }
    return hek === null ? [[i + 1, regel]] : [];
  });
}

/** Regels waar tekst direct onder een `</summary>` staat. */
function summaryInAlinea(bron: string): number[] {
  const regels = new Map(buitenCode(bron));
  return [...regels]
    .filter(([nr, regel]) => /<\/summary>\s*$/.test(regel) && regels.get(nr + 1)?.trim())
    .map(([nr]) => nr);
}

/** Regels met een `<iframe>` waar iets in staat. */
function iframeMetInhoud(bron: string): number[] {
  const tekst = buitenCode(bron);
  const samen = tekst.map(([, regel]) => regel).join('\n');
  return [...samen.matchAll(/<iframe\b[\s\S]*?>([\s\S]*?)<\/iframe>/g)]
    .filter((m) => m[1].trim())
    .map((m) => tekst[samen.slice(0, m.index).split('\n').length - 1][0]);
}

const lessen = siteMappenOpSchijf(ROOT)
  .flatMap(({ map }) => alleLesbestanden(map))
  .filter((pad) => !/[\\/](node_modules|build|static|\.docusaurus)[\\/]/.test(pad))
  .map((pad) => ({ kort: relative(ROOT, pad), bron: readFileSync(pad, 'utf8') }));

describe('HTML in een les', () => {
  it('onder een <summary> staat een lege regel', () => {
    // Zonder die regel maakt MDX er één alinea van, met de <summary> erin. Een
    // <summary> mag niet in een <p>, en de browser haalt hem eruit.
    expect(lessen.length).toBeGreaterThan(500);
    const fout = lessen.flatMap((l) => summaryInAlinea(l.bron).map((nr) => `${l.kort}:${nr}`));
    expect(fout).toEqual([]);
  });

  it('in een <iframe> staat niets', () => {
    // Een browser leest wat erin staat als platte tekst, React als elementen.
    // Zet een link voor wie het iframe niet ziet ernaast.
    const fout = lessen.flatMap((l) => iframeMetInhoud(l.bron).map((nr) => `${l.kort}:${nr}`));
    expect(fout).toEqual([]);
  });

  it('herkent de twee vormen, en laat de goede met rust', () => {
    expect(summaryInAlinea('<details>\n<summary>Tip</summary>\nTekst\n</details>')).toEqual([2]);
    expect(summaryInAlinea('<details>\n<summary>Tip</summary>\n\nTekst\n</details>')).toEqual([]);
    expect(summaryInAlinea('```html\n<summary>Tip</summary>\nTekst\n```')).toEqual([]);
    expect(iframeMetInhoud('a\n<iframe src={Pdf}>\n  Geen pdf?\n</iframe>')).toEqual([2]);
    expect(iframeMetInhoud('<iframe src="x"></iframe>\n<iframe src={Pdf} />')).toEqual([]);
  });
});
