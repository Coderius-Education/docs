import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { MESSAGE_SOURCE, bouwDoc, buildDoc, resolvePath } from './buildDoc';

// buildDoc maakt van de projectbestanden van een leerling één document voor
// de preview-iframe. Hier zat een echte regressie (f71f6b9): een `<script
// src="script.js" defer>` in <head> draaide inline vóór de DOM bestond, dus
// elk project dat de cheatsheet-conventie volgde brak. Deze tests leggen dat
// gedrag en de rest van het inline-werk vast op exacte strings.

const TOKEN = 'tok';
const PNG = 'data:image/png;base64,AAA';

function pagina(head: string, body: string): string {
  return `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;
}

describe('resolvePath', () => {
  it.each([
    ['', './stijl.css', 'stijl.css'],
    ['pages', 'app.js', 'pages/app.js'],
    ['pages', '../style.css', 'style.css'],
    ['a/b', '../../x.css', 'x.css'],
    ['', '../x.css', 'x.css'],
    ['pages', '/img/logo.png', 'img/logo.png'],
    ['pages', './sub/./x.js', 'pages/sub/x.js'],
  ])('vanuit %j lost %j op naar %j', (baseDir, href, verwacht) => {
    expect(resolvePath(baseDir, href)).toBe(verwacht);
  });
});

describe('buildDoc — console-interceptor', () => {
  it('staat direct na <head>, vóór elk ander script, met bron en token', () => {
    const html = pagina('<script>console.log(1)</script>', '');
    const result = buildDoc({ 'index.html': html }, 'index.html', TOKEN);
    expect(result.indexOf('<head>\n<script>')).toBe(html.indexOf('<head>'));
    expect(result.indexOf('<script>')).toBeLessThan(result.indexOf('console.log(1)'));
    expect(result).toContain(`source: '${MESSAGE_SOURCE}'`);
    expect(result).toContain(`token: '${TOKEN}'`);
  });

  it('meldt ook afgewezen promises als JavaScript-fout', () => {
    // Een fout in een .then() of een async functie is geen ErrorEvent maar een
    // afgewezen promise; zonder deze listener blijft de console daar leeg.
    const result = buildDoc({ 'index.html': pagina('', '') }, 'index.html', TOKEN);
    expect(result).toContain("window.addEventListener('error', function(e) {");
    expect(result).toContain("window.addEventListener('unhandledrejection', function(e) {");
  });

  it('meldt een klik op een link naar een projectbestand aan de editor', () => {
    // Issue #92: een klik op <a href="over.html"> liep dood, want de iframe
    // heeft geen bestandslocatie. De editor bouwt dat bestand dan zelf.
    const doc = buildDoc({ 'index.html': '<head></head>' }, 'index.html', 'tok');
    const interceptor = doc.slice(0, doc.indexOf('</script>'));
    expect(interceptor).toContain("document.addEventListener('click', function(e) {");
    expect(interceptor).toContain("closest('a[href]')");
    expect(interceptor).toContain("type: 'navigate'");
    // Externe adressen en target="_blank" blijven aan de browser.
    expect(interceptor).toContain('/^[a-z][a-z0-9+.-]*:/i.test(href)');
    expect(interceptor).toContain("target !== '_self'");
    // Een anker scrolt in de pagina zelf; anders laadt about:srcdoc#x de
    // hele editor-site in de iframe, want srcdoc erft de basis-URL.
    expect(interceptor).toContain("if (href.charAt(0) === '#') {");
    expect(interceptor).toContain('scrollIntoView()');
  });

  it('komt vooraan als er geen <head> is', () => {
    const result = buildDoc({ 'index.html': '<p>hoi</p>' }, 'index.html', TOKEN);
    expect(result.startsWith('<script>')).toBe(true);
    expect(result.endsWith('<p>hoi</p>')).toBe(true);
  });

  it('geeft een lege string voor een onbekend startbestand plus de interceptor', () => {
    const result = buildDoc({}, 'index.html', TOKEN);
    expect(result.startsWith('<script>')).toBe(true);
  });
});

describe('buildDoc — stylesheets', () => {
  const css = 'body{color:red}';

  it.each([
    '<link rel="stylesheet" href="style.css">',
    "<link href='style.css' rel='stylesheet'>",
    '<link rel="stylesheet" href="style.css" />',
  ])('zet %s om in een <style>-blok', (link) => {
    const result = buildDoc(
      { 'index.html': pagina(link, ''), 'style.css': css },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(`<style>\n${css}\n</style>`);
    expect(result).not.toContain('<link');
  });

  it.each([
    '<link rel="stylesheet" href="https://cdn.example/x.css">',
    '<link rel="stylesheet" href="//cdn.example/x.css">',
    '<link rel="stylesheet" href="bestaat-niet.css">',
  ])('laat %s staan', (link) => {
    const result = buildDoc(
      { 'index.html': pagina(link, ''), 'style.css': css },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(link);
  });

  it('escapet een letterlijke </style> in de CSS', () => {
    const result = buildDoc(
      {
        'index.html': pagina('<link rel="stylesheet" href="style.css">', ''),
        'style.css': 'a{}</style><b>',
      },
      'index.html',
      TOKEN,
    );
    expect(result).toContain('a{}<\\/style><b>');
  });

  it('herschrijft url(...) relatief aan de map van het CSS-bestand', () => {
    const files = {
      'index.html': pagina('<link rel="stylesheet" href="css/stijl.css">', ''),
      'css/stijl.css': 'h1{background:url("../img/a.png")} h2{background:url(../img/a.png)}',
      'img/a.png': PNG,
    };
    const result = buildDoc(files, 'index.html', TOKEN);
    expect(result).toContain(`h1{background:url(${PNG})} h2{background:url(${PNG})}`);
  });

  it('laat url(...) naar tekst of externe bronnen ongemoeid', () => {
    const files = {
      'index.html': pagina('<link rel="stylesheet" href="stijl.css">', ''),
      'stijl.css': 'a{background:url(tekst.txt)} b{background:url(https://x/y.png)}',
      'tekst.txt': 'geen afbeelding',
    };
    const result = buildDoc(files, 'index.html', TOKEN);
    expect(result).toContain('a{background:url(tekst.txt)} b{background:url(https://x/y.png)}');
  });
});

describe('buildDoc — scripts', () => {
  const js = 'document.getElementById("x")';

  it('zet een script inline in een blok, zonder try eromheen', () => {
    // Met try { … } catch rond de code ving de editor elke fout zelf, zonder
    // regel, en gaf een vergeten accolade een melding over zijn catch. Het
    // blok houdt let en const bij het bestand: twee scripts met elk een
    // `const knop` werkten met de try, en blijven werken.
    const result = buildDoc(
      { 'index.html': pagina('', '<script src="script.js"></script>'), 'script.js': js },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(`<script>\n{\n${js}\n}\n</script>`);
    expect(result).not.toContain(`try {\n${js}`);
    expect(result).not.toContain('src=');
  });

  it('twee scripts met dezelfde const draaien allebei, zoals met de try van eerst', () => {
    const result = buildDoc(
      {
        'index.html': pagina(
          '',
          '<script src="menu.js"></script><script src="slider.js"></script>',
        ),
        'menu.js': 'const knoppen = 1;\nvolgorde.push("menu");',
        'slider.js': 'const knoppen = 2;\nvolgorde.push("slider");',
      },
      'index.html',
      TOKEN,
    );
    // De scripts zoals de browser ze krijgt, na elkaar in één globale ruimte.
    const scripts = [...result.matchAll(/<script>\n(\{[\s\S]*?\})\n<\/script>/g)].map((m) => m[1]);
    expect(scripts).toHaveLength(2);
    const ruimte = { volgorde: [] as string[] };
    for (const code of scripts) runInNewContext(code, ruimte);
    expect(ruimte.volgorde).toEqual(['menu', 'slider']);
  });

  it('escapet een letterlijke </script> in de code', () => {
    const result = buildDoc(
      {
        'index.html': pagina('', '<script src="script.js"></script>'),
        'script.js': 'x = "</script>"',
      },
      'index.html',
      TOKEN,
    );
    expect(result).toContain('x = "<\\/script>"');
  });

  it.each([
    '<script src="https://cdn.example/x.js"></script>',
    '<script src="bestaat-niet.js"></script>',
  ])('laat %s staan', (tag) => {
    const result = buildDoc({ 'index.html': pagina('', tag) }, 'index.html', TOKEN);
    expect(result).toContain(tag);
  });

  it.each([
    '<script src="script.js" defer></script>',
    '<script src="script.js" async></script>',
    '<script defer src="script.js"></script>',
    '<script src="script.js" DEFER></script>',
  ])('verplaatst %s uit <head> naar vlak vóór </body>, ná de DOM (f71f6b9)', (tag) => {
    const html = pagina(tag, '<p id="x"></p>');
    const result = buildDoc({ 'index.html': html, 'script.js': js }, 'index.html', TOKEN);
    const head = result.slice(0, result.indexOf('</head>'));
    expect(head).not.toContain(js);
    expect(result.indexOf(js)).toBeGreaterThan(result.indexOf('<p id="x"></p>'));
    expect(result).toContain(`${js}\n}\n</script>\n</body>`);
  });

  it('houdt de volgorde van meerdere uitgestelde scripts aan', () => {
    const html = pagina(
      '<script src="een.js" defer></script><script src="twee.js" defer></script>',
      '<p></p>',
    );
    const result = buildDoc(
      { 'index.html': html, 'een.js': 'EEN()', 'twee.js': 'TWEE()' },
      'index.html',
      TOKEN,
    );
    expect(result.indexOf('EEN()')).toBeLessThan(result.indexOf('TWEE()'));
    expect(result.indexOf('EEN()')).toBeGreaterThan(result.indexOf('<p></p>'));
  });

  it('laat een script zonder defer/async op zijn plek in <head>', () => {
    const html = pagina('<script src="script.js"></script>', '<p></p>');
    const result = buildDoc({ 'index.html': html, 'script.js': js }, 'index.html', TOKEN);
    expect(result.indexOf(js)).toBeLessThan(result.indexOf('<body>'));
  });

  it('ziet een bestandsnaam als async.js niet aan voor het attribuut', () => {
    const html = pagina('<script src="async.js"></script>', '<p></p>');
    const result = buildDoc({ 'index.html': html, 'async.js': js }, 'index.html', TOKEN);
    expect(result.indexOf(js)).toBeLessThan(result.indexOf('<body>'));
  });

  it('plakt uitgestelde scripts achteraan als er geen </body> is', () => {
    const result = buildDoc(
      { 'index.html': '<p></p><script src="script.js" defer></script>', 'script.js': js },
      'index.html',
      TOKEN,
    );
    expect(result.indexOf(js)).toBeGreaterThan(result.indexOf('<p></p>'));
    expect(result.trimEnd().endsWith('</script>')).toBe(true);
  });
});

describe('buildDoc — afbeeldingen', () => {
  it('vult de data-URL in en laat de andere attributen staan', () => {
    const result = buildDoc(
      {
        'index.html': pagina(
          '',
          '<img class="a" src="img/logo.png" alt="x"><img src=\'img/logo.png\'>',
        ),
        'img/logo.png': PNG,
      },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(`<img class="a" src="${PNG}" alt="x">`);
    expect(result).toContain(`<img src="${PNG}">`);
  });

  it.each([
    '<img src="https://cdn.example/x.png">',
    '<img src="bestaat-niet.png">',
    '<img src="tekst.txt">',
  ])('laat %s staan', (tag) => {
    const result = buildDoc(
      { 'index.html': pagina('', tag), 'tekst.txt': 'geen afbeelding' },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(tag);
  });

  // Sinds leerlingen zelf bestanden uploaden, staan er ook geluid, video en
  // een favicon in een project. Een src die niet naar een data-URL wordt
  // herschreven, wijst in de srcdoc-iframe naar niets.
  it('vult ook audio, video, source en een favicon in', () => {
    const MP3 = 'data:audio/mpeg;base64,BBB';
    const result = buildDoc(
      {
        'index.html': pagina(
          '<link rel="icon" href="img/logo.png">',
          '<audio controls src="geluid/piep.mp3"></audio><video><source src="geluid/piep.mp3" type="audio/mpeg"></video>',
        ),
        'img/logo.png': PNG,
        'geluid/piep.mp3': MP3,
      },
      'index.html',
      TOKEN,
    );
    expect(result).toContain(`<link rel="icon" href="${PNG}">`);
    expect(result).toContain(`<audio controls src="${MP3}">`);
    expect(result).toContain(`<source src="${MP3}" type="audio/mpeg">`);
  });
});

describe('bouwDoc — de regel van een fout in het bestand van de leerling', () => {
  // De browser noemt bij een fout de regel in het document van het
  // voorbeeld. Daar staat het script van de editor bovenaan, de CSS op de
  // plek van de <link> en een script met defer onderaan.
  const html = [
    '<!DOCTYPE html>', // 1
    '<html>', // 2
    '<head>', // 3
    '  <link rel="stylesheet" href="css/stijl.css">', // 4
    '  <script src="js/app.js" defer></script>', // 5
    '</head>', // 6
    '<body>', // 7
    '  <button onclick="klik()">Klik</button>', // 8
    '  <script src="hulp.js"></script>', // 9
    '</body>', // 10
    '</html>', // 11
  ].join('\n');
  const files = {
    'index.html': html,
    'css/stijl.css': 'p {\n  color: red;\n}',
    'js/app.js': 'function klik() {\n  kapot();\n}',
    'hulp.js': 'const a = 1;\nconst b = a.x.y;',
  };
  const { doc, plek } = bouwDoc(files, 'index.html', TOKEN);
  const docRegel = (tekst: string) => {
    const i = doc.indexOf(tekst);
    expect(i, tekst).toBeGreaterThanOrEqual(0);
    return doc.slice(0, i).split('\n').length;
  };

  it('een regel van een script, ook een in een map en een met defer', () => {
    expect(plek(docRegel('  kapot();'))).toEqual({ bestand: 'js/app.js', regel: 2 });
    expect(plek(docRegel('const b = a.x.y;'))).toEqual({ bestand: 'hulp.js', regel: 2 });
  });

  it('een regel van de HTML, vóór en na wat de editor erin zette', () => {
    expect(plek(1)).toEqual({ bestand: 'index.html', regel: 1 });
    expect(plek(docRegel('onclick="klik()"'))).toEqual({ bestand: 'index.html', regel: 8 });
    expect(plek(docRegel('</html>'))).toEqual({ bestand: 'index.html', regel: 11 });
  });

  it('een regel van de CSS, en geen plek voor het script van de editor', () => {
    expect(plek(docRegel('  color: red;'))).toEqual({ bestand: 'css/stijl.css', regel: 2 });
    expect(plek(docRegel("window.addEventListener('error'"))).toBeNull();
  });

  it('de accolade die het blok sluit, hoort bij het bestand, zonder regel', () => {
    // Een vergeten accolade meldt de browser op de regel van die accolade:
    // de melding zegt dan "Fout in hulp.js", zoals in de web-cursus.
    const regels = doc.split('\n');
    const sluit = regels.findIndex((r, i) => r === '}' && regels[i - 1] === 'const b = a.x.y;');
    expect(sluit).toBeGreaterThan(0);
    expect(plek(sluit + 1)).toEqual({ bestand: 'hulp.js', regel: null });
    expect(plek(sluit + 2)).toEqual({ bestand: 'hulp.js', regel: null });
  });

  it('een inline script na een extern script op dezelfde regel hoort bij de HTML', () => {
    const met = bouwDoc(
      {
        'index.html': '<body>\n<script src="a.js"></script><script>kapot()</script>\n</body>',
        'a.js': 'const a = 1;',
      },
      'index.html',
      TOKEN,
    );
    const regels = met.doc.split('\n');
    const r = regels.findIndex((x) => x.includes('kapot()'));
    expect(met.plek(r + 1)).toEqual({ bestand: 'index.html', regel: 2 });
  });

  it('een inline script na een stylesheet of direct na <head> hoort bij de HTML', () => {
    const met = bouwDoc(
      {
        'index.html':
          '<head><script>eerst()</script>\n<link rel="stylesheet" href="s.css"><script>kapot()</script>\n</head>',
        's.css': 'p {}',
      },
      'index.html',
      TOKEN,
    );
    const regels = met.doc.split('\n');
    const regelVan = (tekst: string) => met.plek(regels.findIndex((x) => x.includes(tekst)) + 1);
    expect(regelVan('eerst()')).toEqual({ bestand: 'index.html', regel: 1 });
    expect(regelVan('kapot()')).toEqual({ bestand: 'index.html', regel: 2 });
  });

  it('een $& in de code blijft letterlijk staan', () => {
    const met = bouwDoc(
      { 'index.html': pagina('', '<script src="s.js"></script>'), 's.js': "x = '$&';" },
      'index.html',
      TOKEN,
    );
    expect(met.doc).toContain("x = '$&';");
  });

  it('de pagina meldt een fout aan de editor, met de regel en de stapel', () => {
    const interceptor = doc.slice(0, doc.indexOf('</script>'));
    expect(interceptor).toContain("type: 'fout',");
    expect(interceptor).toContain('meldFout(f === null ? m : f, e.lineno, e.filename);');
    expect(interceptor).toContain("'Uncaught ' + f.name + ': ' + f.message");
  });
});
