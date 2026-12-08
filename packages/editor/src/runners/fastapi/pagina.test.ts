// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  BRON,
  bouwPagina,
  cssVerwijzingen,
  eigenPad,
  formulierVerzoek,
  hulpbronnen,
  leesBericht,
} from './pagina';
import type { Antwoord } from './verzoek';

// Een HTML-antwoord van de app als pagina in het paneel. Of een klik, een
// formulier en een fetch in het iframe echt bij de app uitkomen, ziet alleen
// een browser (in Chromium nagespeeld); hier staat wat de editor ermee doet.

const css = (tekst: string): Antwoord => ({
  status: 200,
  headers: [['content-type', 'text/css; charset=utf-8']],
  ms: 1,
  bytes: tekst.length,
  tekst,
});

describe('eigenPad', () => {
  it('een adres van de app wordt een pad', () => {
    expect(eigenPad('/boeken', '/')).toBe('/boeken');
    expect(eigenPad('/boeken?gelezen=true', '/')).toBe('/boeken?gelezen=true');
    // url_for in een template geeft het volle adres.
    expect(eigenPad('http://localhost:8000/static/stijl.css', '/')).toBe('/static/stijl.css');
    expect(eigenPad('http://127.0.0.1:8000/x', '/')).toBe('/x');
  });

  it('een relatief adres hangt af van de pagina', () => {
    expect(eigenPad('nieuw', '/boeken/')).toBe('/boeken/nieuw');
    expect(eigenPad('nieuw', '/boeken/1')).toBe('/boeken/nieuw');
    expect(eigenPad('../', '/boeken/1/bewerk')).toBe('/boeken/');
    expect(eigenPad('?pagina=2', '/boeken')).toBe('/boeken?pagina=2');
  });

  it('wat ergens anders heen wijst, is geen pad van de app', () => {
    expect(eigenPad('https://unpkg.com/htmx.org', '/')).toBeNull();
    expect(eigenPad('//cdn.example.com/x.js', '/')).toBeNull();
    expect(eigenPad('data:image/png;base64,AAAA', '/')).toBeNull();
    expect(eigenPad('mailto:iemand@example.com', '/')).toBeNull();
    expect(eigenPad('#boven', '/')).toBeNull();
    expect(eigenPad('', '/')).toBeNull();
    expect(eigenPad(null, '/')).toBeNull();
  });
});

const PAGINA = `<!DOCTYPE html>
<html><head>
<title>Boeken</title>
<link rel="stylesheet" href="/static/stijl.css">
<link rel="stylesheet" href="https://cdn.example.com/extern.css">
<script src="/static/app.js"></script>
<script src="https://unpkg.com/htmx.org"></script>
</head><body>
<h1>Boeken</h1>
<img src="/static/kaft.png" alt="Kaft">
<img src="/static/kaft.png" alt="Nog een keer">
<a href="/boeken/1">Het achterhuis</a>
</body></html>`;

describe('hulpbronnen', () => {
  it('noemt elk bestand van de app één keer, en niets van buiten', () => {
    expect(hulpbronnen(PAGINA, '/')).toEqual([
      '/static/stijl.css',
      '/static/app.js',
      '/static/kaft.png',
    ]);
  });
});

describe('cssVerwijzingen', () => {
  it('noemt wat een stylesheet bij de app haalt, relatief aan de stylesheet', () => {
    const tekst =
      '@font-face { src: url(\'fonts/x.woff2\') } body { background: url(../bg.png) } a { background: url("https://example.com/a.png") } b { background: url(data:image/png;base64,AA) }';
    expect(cssVerwijzingen(tekst, '/static/css/stijl.css')).toEqual([
      '/static/css/fonts/x.woff2',
      '/static/bg.png',
    ]);
  });
});

describe('bouwPagina', () => {
  const bronnen: Record<string, Antwoord> = {
    '/static/stijl.css': css('h1 { color: green; }'),
    '/static/app.js': {
      ...css('console.log("</script>");'),
      headers: [['content-type', 'text/javascript']],
    },
    '/static/kaft.png': {
      status: 200,
      headers: [['content-type', 'image/png']],
      ms: 1,
      bytes: 3,
      base64: 'AAAA',
    },
  };
  const doc = bouwPagina(PAGINA, '/', bronnen, 'tok');
  const dom = new DOMParser().parseFromString(doc, 'text/html');

  it('zet de stylesheet van de app in de pagina', () => {
    expect(dom.querySelector('style')?.textContent).toBe('h1 { color: green; }');
    expect(dom.querySelector('link[href="/static/stijl.css"]')).toBeNull();
  });

  it('een stylesheet voor de printer blijft voor de printer', () => {
    // <link media="print"> werd een <style> zonder media, en gold op het scherm.
    const html = '<link rel="stylesheet" href="/static/stijl.css" media="print"><p>x</p>';
    const uit = new DOMParser().parseFromString(bouwPagina(html, '/', bronnen, 'tok'), 'text/html');
    expect(uit.querySelector('style')?.getAttribute('media')).toBe('print');
  });

  it('geeft de pagina de cookies die een script mag zien, veilig in het script', () => {
    const uit = bouwPagina('<p>x</p>', '/', {}, 'tok', 'naam=Sam; x=</script><b>');
    expect(uit).toContain('var koekjes = "naam=Sam; x=\\u003c/script>\\u003cb>";');
    // Het script van de editor is nog één script.
    expect(uit.match(/<script>/g)?.length).toBe(1);
  });

  it('een cookie die de pagina zet, is een bericht aan de editor', () => {
    const data = { source: BRON, token: 'tok', type: 'cookie', tekst: 'thema=donker' };
    expect(leesBericht(data, 'tok')).toEqual(data);
  });

  it('laat staan wat van buiten komt', () => {
    expect(dom.querySelector('link[href="https://cdn.example.com/extern.css"]')).not.toBeNull();
    expect(dom.querySelector('script[src="https://unpkg.com/htmx.org"]')).not.toBeNull();
  });

  it('een script van de app blijft een script met een src, zodat defer werkt', () => {
    // Als tekst in de pagina doet defer niets: een script in de <head>
    // draaide dan vóór de <body> er was, en getElementById gaf null. Dat is
    // precies de fout die de les belooft zónder defer.
    const metDefer = bouwPagina(
      '<head><script src="/static/app.js" defer></script></head><body><p id="p"></p></body>',
      '/',
      bronnen,
      'tok',
    );
    const script = new DOMParser()
      .parseFromString(metDefer, 'text/html')
      .querySelector('script[defer]');
    expect(script?.getAttribute('src')).toMatch(
      /^data:text\/javascript;charset=utf-8,console\.log/,
    );
    expect(script?.textContent).toBe('');
    expect(dom.querySelector('script[src="/static/app.js"]')).toBeNull();
  });

  it('voor de pagina zelf is haar adres dat van de app', () => {
    // Zonder <base> wees new Image().src = "/static/kaft.png" of
    // location.href = "/boeken" naar de site van de editor.
    expect(dom.querySelector('base')?.getAttribute('href')).toBe('http://localhost:8000/');
    const dieper = bouwPagina('<p>x</p>', '/boeken/1?a=b', {}, 'tok');
    expect(dieper).toContain('<base href="http://localhost:8000/boeken/1?a=b">');
    // Een <base> van de leerling gaat voor.
    const eigen = bouwPagina('<head><base href="/static/"></head>', '/', {}, 'tok');
    expect(eigen.match(/<base /g)).toHaveLength(1);
  });

  it('een stylesheet krijgt de bestanden waar hij naar wijst', () => {
    const metAchtergrond = bouwPagina(
      '<link rel="stylesheet" href="/static/css/stijl.css"><style>h1 { background: url(/static/kaft.png) }</style>',
      '/',
      {
        '/static/css/stijl.css': css(
          'body { background: url("../kaft.png"); } p { cursor: url(https://example.com/x.cur), auto; }',
        ),
        '/static/kaft.png': bronnen['/static/kaft.png'],
      },
      'tok',
    );
    expect(metAchtergrond).toContain('body { background: url("data:image/png;base64,AAAA"); }');
    expect(metAchtergrond).toContain('h1 { background: url("data:image/png;base64,AAAA") }');
    // Wat van buiten komt, blijft staan.
    expect(metAchtergrond).toContain('url(https://example.com/x.cur)');
  });

  it('een plaatje wordt een data-adres', () => {
    const plaatjes = Array.from(dom.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(plaatjes).toEqual(['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA']);
  });

  it('het script van de editor staat vóór alles van de leerling', () => {
    expect(doc.indexOf(`"${BRON}"`)).toBeGreaterThan(0);
    expect(doc.indexOf(`"${BRON}"`)).toBeLessThan(doc.indexOf('<title>'));
    expect(doc).toContain('"tok"');
  });

  it('een bestand dat de app niet gaf, laadt de browser niet ergens anders', () => {
    // Een tikfout in het pad: de app antwoordt 404. Met het adres er nog in
    // haalde de browser het bij de echte localhost:8000, waar thuis de server
    // van de leerling draait.
    const html =
      '<link rel="stylesheet" href="/static/css/stijl.css"><img src="/weg.png"><script src="/weg.js"></script>';
    const weg: Antwoord = { status: 404, headers: [], ms: 1, bytes: 9, tekst: 'Not Found' };
    const uit = new DOMParser().parseFromString(
      bouwPagina(html, '/', { '/static/css/stijl.css': weg, '/weg.png': weg, '/weg.js': weg }, 't'),
      'text/html',
    );
    expect(uit.querySelector('link')?.getAttribute('href')).toBe('data:,');
    expect(uit.querySelector('link')?.getAttribute('data-adres')).toBe('/static/css/stijl.css');
    expect(uit.querySelector('img')?.getAttribute('src')).toBe('data:,');
    expect(uit.querySelector('script[data-adres]')?.getAttribute('src')).toBe('data:,');
  });

  it('de tekst van een 404 wordt geen stylesheet', () => {
    const zonder = bouwPagina(
      PAGINA,
      '/',
      { '/static/stijl.css': { ...css('Not Found'), status: 404 } },
      'tok',
    );
    expect(zonder).toContain('data-adres="/static/stijl.css"');
    expect(zonder).not.toContain('<style>');
  });
});

describe('leesBericht', () => {
  it('leest alleen een bericht van deze pagina', () => {
    const goed = { source: BRON, token: 'tok', type: 'ga', href: '/boeken' };
    expect(leesBericht(goed, 'tok')).toEqual(goed);
    expect(leesBericht({ ...goed, token: 'ander' }, 'tok')).toBeNull();
    expect(leesBericht({ ...goed, source: 'coderius-editor' }, 'tok')).toBeNull();
    expect(leesBericht({ ...goed, type: 'iets' }, 'tok')).toBeNull();
    expect(leesBericht('tekst', 'tok')).toBeNull();
    expect(leesBericht(null, 'tok')).toBeNull();
  });
});

describe('formulierVerzoek', () => {
  it('met GET staan de velden in de query', () => {
    expect(formulierVerzoek('GET', '/zoek?oud=1', 'q=boek')).toEqual({
      methode: 'GET',
      pad: '/zoek?q=boek',
    });
    expect(formulierVerzoek('GET', '/zoek', '')).toEqual({ methode: 'GET', pad: '/zoek' });
  });

  it('met POST staan ze in de body', () => {
    expect(formulierVerzoek('POST', '/boeken', 'titel=x')).toEqual({
      methode: 'POST',
      pad: '/boeken',
      headers: [['content-type', 'application/x-www-form-urlencoded']],
      body: 'titel=x',
    });
  });
});
