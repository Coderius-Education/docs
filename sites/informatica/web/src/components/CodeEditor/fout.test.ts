import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bouwDoc } from './buildDoc';
import { foutVan } from './fout';

// Bij een fout zet het oefenveld een melding boven de code: de soort, de
// regel in het bestand van de leerling en links naar de uitleg. De browser
// noemt de regel in het document van het voorbeeld; daar staan de scripts
// van het veld boven de HTML en een `try` om de JavaScript. De meldingen
// hieronder zijn die van Chromium, nagespeeld in een srcdoc-iframe.

const HTML = [
  '<!DOCTYPE html>', // 1
  '<html>', // 2
  '<head>', // 3
  '  <link rel="stylesheet" href="style.css">', // 4
  '</head>', // 5
  '<body>', // 6
  '  <p id="bericht">Tekst</p>', // 7
  '  <button onclick="zegHoi()">Klik</button>', // 8
  '  <script src="script.js"></script>', // 9
  '</body>', // 10
  '</html>', // 11
].join('\n');
const CSS = ['p {', '  color: red;', '}'].join('\n');
const JS = [
  'function zegHoi() {', // 1
  "  const p = document.getElementById('Bericht');", // 2
  "  p.textContent = 'Hoi';", // 3
  '}', // 4
].join('\n');

/** De regel van het document waarop deze tekst staat (vanaf 1). */
function docRegel(doc: string, tekst: string): number {
  const i = doc.indexOf(tekst);
  expect(i, tekst).toBeGreaterThanOrEqual(0);
  return doc.slice(0, i).split('\n').length;
}

describe('de regel van een fout in het bestand van de leerling', () => {
  const { doc, plek } = bouwDoc(HTML, CSS, JS, 'veld');

  it('een regel van script.js', () => {
    expect(plek(docRegel(doc, 'function zegHoi()'))).toEqual({ bestand: 'script.js', regel: 1 });
    expect(plek(docRegel(doc, "p.textContent = 'Hoi';"))).toEqual({
      bestand: 'script.js',
      regel: 3,
    });
  });

  it('een regel van index.html, vóór en na de scripts van het veld en de CSS', () => {
    expect(plek(1)).toEqual({ bestand: 'index.html', regel: 1 });
    expect(plek(docRegel(doc, '<head>'))).toEqual({ bestand: 'index.html', regel: 3 });
    expect(plek(docRegel(doc, '<p id="bericht">'))).toEqual({ bestand: 'index.html', regel: 7 });
    expect(plek(docRegel(doc, 'onclick="zegHoi()"'))).toEqual({ bestand: 'index.html', regel: 8 });
    expect(plek(docRegel(doc, '</html>'))).toEqual({ bestand: 'index.html', regel: 11 });
  });

  it('een regel van de CSS', () => {
    expect(plek(docRegel(doc, 'color: red;'))).toEqual({ bestand: 'style.css', regel: 2 });
  });

  it('een regel die het veld zelf schreef, is van niemand', () => {
    expect(plek(docRegel(doc, "type: 'eigen'"))).toBeNull();
    expect(plek(docRegel(doc, '<script data-script-js>'))).toBeNull();
    expect(plek(docRegel(doc, '<script data-script-js>') + 1)).toBeNull();
    expect(plek(0)).toBeNull();
    expect(plek(100000)).toBeNull();
  });

  // Een accolade vergeten of te veel: de browser wijst naar de accolade die
  // het veld na de code zet. De fout hoort bij script.js, zonder regel.
  it('de accolade na de JavaScript hoort bij script.js, zonder regel', () => {
    const slot = docRegel(doc, "p.textContent = 'Hoi';") + 2;
    expect(doc.split('\n')[slot - 1]).toBe('}');
    expect(plek(slot)).toEqual({ bestand: 'script.js', regel: null });
  });

  it('elke regel van elk bestand is terug te vinden, in volgorde', () => {
    const regels = doc.split('\n').map((_, i) => plek(i + 1));
    const van = (bestand: string) =>
      regels.filter((r) => r?.bestand === bestand && r.regel !== null).map((r) => r?.regel);
    expect(van('script.js')).toEqual([1, 2, 3, 4]);
    expect(van('style.css')).toEqual([1, 2, 3]);
    // Regel 4 (de link) en regel 9 (het script) zijn vervangen: daar staat de
    // inspringing van de leerling nog, en dan de CSS of niets.
    expect(van('index.html')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('zonder <head>, zonder </body> en zonder <link>', () => {
    const kaal = bouwDoc('<p id="a">x</p>\n<button onclick="weg()">k</button>', '', 'weg2();', 'v');
    expect(kaal.plek(docRegel(kaal.doc, '<p id="a">'))).toEqual({
      bestand: 'index.html',
      regel: 1,
    });
    expect(kaal.plek(docRegel(kaal.doc, 'onclick="weg()"'))).toEqual({
      bestand: 'index.html',
      regel: 2,
    });
    expect(kaal.plek(docRegel(kaal.doc, 'weg2();'))).toEqual({ bestand: 'script.js', regel: 1 });
  });

  it('een <script> in de HTML houdt de regels van index.html', () => {
    const html =
      '<html>\n<head></head>\n<body>\n<script>\nlet x = 1;\nx.weg();\n</script>\n</body>\n</html>';
    const b = bouwDoc(html, '', '', 'v');
    expect(b.plek(docRegel(b.doc, 'x.weg();'))).toEqual({ bestand: 'index.html', regel: 6 });
  });

  // `replace` leest `$&` en `$'` in de vervanging als een patroon: de
  // JavaScript van de leerling kwam dan verminkt in het voorbeeld.
  it('tekens die voor replace een patroon zijn, blijven staan', () => {
    const js = "const prijs = '$&';\nconst rest = \"$'\";\nconst begin = '$`' + '$1' + '$$';";
    const css = "p::before { content: '$&'; }";
    const b = bouwDoc(HTML, css, js, 'v');
    expect(b.doc).toContain(js);
    expect(b.doc).toContain(css);
    expect(b.doc.split('</body>').length).toBe(2);
  });
});

describe('de fout voor de melding', () => {
  const { doc, plek } = bouwDoc(HTML, CSS, JS, 'veld');
  const regel3 = docRegel(doc, "p.textContent = 'Hoi';");
  const knop = docRegel(doc, 'onclick="zegHoi()"');

  it('een fout bij een klik: soort, tekst en de regel in script.js', () => {
    expect(
      foutVan(
        {
          naam: 'TypeError',
          tekst: "Cannot set properties of null (setting 'textContent')",
          regel: regel3,
          stapel: `TypeError: Cannot set properties of null\n    at zegHoi (about:srcdoc:${regel3}:17)\n    at HTMLButtonElement.onclick (about:srcdoc:${knop}:34)`,
        },
        plek,
      ),
    ).toEqual({
      tekst: "TypeError: Cannot set properties of null (setting 'textContent')",
      soort: 'TypeError',
      regel: 3,
      bestand: 'script.js',
    });
  });

  it('een fout in een onclick: de regel in index.html', () => {
    expect(
      foutVan({ naam: 'ReferenceError', tekst: 'zegHoi is not defined', regel: knop }, plek),
    ).toEqual({
      tekst: 'ReferenceError: zegHoi is not defined',
      soort: 'ReferenceError',
      regel: 8,
      bestand: 'index.html',
    });
  });

  it('een accolade vergeten in script.js: het bestand, zonder regel', () => {
    const slot = docRegel(doc, "p.textContent = 'Hoi';") + 2;
    expect(
      foutVan({ naam: 'SyntaxError', tekst: 'Unexpected end of input', regel: slot }, plek),
    ).toEqual({
      tekst: 'SyntaxError: Unexpected end of input',
      soort: 'SyntaxError',
      regel: null,
      bestand: 'script.js',
    });
  });

  it('een afgewezen promise: de regel staat in de stapel', () => {
    for (const stapel of [
      `TypeError: Assignment to constant variable.\n    at about:srcdoc:${regel3}:6`,
      // Firefox en Safari, zonder kopregel.
      `@about:srcdoc:${regel3}:6`,
    ]) {
      expect(
        foutVan({ naam: 'TypeError', tekst: 'Assignment to constant variable.', stapel }, plek),
      ).toMatchObject({ regel: 3, bestand: 'script.js' });
    }
  });

  it('een fout zonder object erbij: de soort uit de tekst', () => {
    expect(
      foutVan({ naam: null, tekst: 'Uncaught SyntaxError: Unexpected end of input' }, plek),
    ).toEqual({
      tekst: 'SyntaxError: Unexpected end of input',
      soort: 'SyntaxError',
      regel: null,
      bestand: null,
    });
    expect(foutVan({ tekst: 'ReferenceError: x is not defined' }, plek).soort).toBe(
      'ReferenceError',
    );
  });

  it('iets anders dan een fout gegooid (throw "kapot"): geen soort', () => {
    expect(foutVan({ naam: null, tekst: 'Uncaught kapot', regel: regel3 }, plek)).toEqual({
      tekst: 'kapot',
      soort: null,
      regel: 3,
      bestand: 'script.js',
    });
  });

  it('een fout zonder tekst is alleen zijn soort', () => {
    expect(foutVan({ naam: 'Error', tekst: '' }, plek).tekst).toBe('Error');
  });

  it('een regel van het veld zelf of van de CSS is geen regel van de leerling', () => {
    const veld = docRegel(doc, "type: 'eigen'");
    const css = docRegel(doc, 'color: red;');
    for (const regel of [veld, css, 0, -1, 99999]) {
      expect(foutVan({ naam: 'TypeError', tekst: 'x', regel }, plek)).toMatchObject({
        regel: null,
        bestand: null,
      });
    }
  });
});

// Wanneer het veld de melding zet en weghaalt. In Chromium nagespeeld op de
// gebouwde site (les script.js): een fout bij het laden en dan een klik met
// een tweede fout (de eerste blijft staan), Run en Reset (weg).
describe('het veld zet en wist de melding op de goede momenten', () => {
  const bron = readFileSync(fileURLToPath(new URL('./CodeEditor.tsx', import.meta.url)), 'utf8');

  it('alleen in een veld met een Run-knop, en de eerste fout blijft staan', () => {
    // In een veld dat meeloopt met het typen is halve code telkens een fout:
    // de melding sprong dan op en neer, en de editor eronder mee.
    expect(bron).toContain(
      'if (!livePreview) setFout((eerste) => eerste ?? foutVan(e.data, plekRef.current));',
    );
  });

  it('een pagina die opnieuw laadt, begint zonder melding: Run, Reset en Terug', () => {
    const herlaad = bron.slice(
      bron.indexOf('const herlaadEigenPagina = useCallback'),
      bron.indexOf('// Het werk van de leerling blijft bewaard'),
    );
    expect(herlaad).toContain('setFout(null);');
    const run = bron.slice(bron.indexOf('const handleRun'), bron.indexOf('const handleReset'));
    expect(run).toContain('herlaadEigenPagina();');
    const reset = bron.slice(bron.indexOf('const handleReset'), bron.indexOf('// Escape sluit'));
    expect(reset).toContain('herlaadEigenPagina();');
    expect(bron).toContain('onTerug={herlaadEigenPagina}');
  });

  it('Run onthoudt bij het document de regels van de bestanden', () => {
    const run = bron.slice(bron.indexOf('const handleRun'), bron.indexOf('const handleReset'));
    expect(run).toContain('const gebouwd = bouwDoc(html, css, js, veldId);');
    expect(run).toContain('plekRef.current = gebouwd.plek;');
    expect(run).toContain('setSrcDoc(gebouwd.doc);');
  });

  it('de melding staat boven de code en het voorbeeld, en gaat van de hoogte af', () => {
    const melding = bron.indexOf('<FoutMelding fout={fout} uitleg={FOUT_UITLEG}');
    expect(melding).toBeGreaterThan(0);
    expect(melding).toBeLessThan(bron.indexOf('<div className={styles.werkvlak}'));
    expect(bron).toContain(
      'setPassend(pasHoogte(ruimte, Math.max(MIN_MET_MELDING, MIN_HOOGTE - melding)));',
    );
  });
});
