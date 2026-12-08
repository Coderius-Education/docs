// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BRON, bouwPagina, eigenPad, formulierVerzoek, hulpbronnen, leesBericht } from './pagina';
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

  it('laat staan wat van buiten komt', () => {
    expect(dom.querySelector('link[href="https://cdn.example.com/extern.css"]')).not.toBeNull();
    expect(dom.querySelector('script[src="https://unpkg.com/htmx.org"]')).not.toBeNull();
  });

  it('zet het script erin, zonder dat een </script> in de code het afbreekt', () => {
    expect(doc).toContain('console.log("<\\/script>");');
    expect(dom.querySelector('script[src="/static/app.js"]')).toBeNull();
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

  it('een bestand dat de app niet gaf, blijft staan', () => {
    const zonder = bouwPagina(
      PAGINA,
      '/',
      { '/static/stijl.css': { ...css('Not Found'), status: 404 } },
      'tok',
    );
    expect(zonder).toContain('href="/static/stijl.css"');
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
