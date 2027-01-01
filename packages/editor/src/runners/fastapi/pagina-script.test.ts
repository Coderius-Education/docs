// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { siteDir } from '@coderius/shared/sites';
import { afterEach, describe, expect, it } from 'vitest';
import { BRON, bouwPagina, metLocatie } from './pagina';
import type { Antwoord } from './verzoek';

// jsdom staat in de root (de omgeving van vitest), zonder eigen types.
interface Dom {
  window: Window & typeof globalThis & { close(): void };
}
type JsDomKlasse = new (
  html: string,
  opties: { runScripts: string; resources: string; url: string; beforeParse(w: Window): void },
) => Dom;
const { JSDOM } = createRequire(join(process.cwd(), 'package.json'))('jsdom') as {
  JSDOM: JsDomKlasse;
};

// De pagina in het paneel heeft geen echt adres (about:srcdoc). Een
// doorloop van de route Veiligheid in de editor vond: location.search was
// leeg (de link ?bericht= uit de les over DOM-XSS vulde niets in), htmx viel
// bij het laden om op new URL(…, window.origin), en XMLHttpRequest kwam niet
// bij de app. Hier draait het script van de pagina echt, in jsdom, met de
// editor nagespeeld als de ontvanger van de berichten.

// vitest draait vanuit de root van de repo; in jsdom is import.meta.url geen file-adres.
const HTMX = readFileSync(
  join(process.cwd(), siteDir('fullstack'), 'static/htmx/htmx.min.js'),
  'utf8',
);

const js = (tekst: string): Antwoord => ({
  status: 200,
  headers: [['content-type', 'text/javascript; charset=utf-8']],
  ms: 1,
  bytes: tekst.length,
  tekst,
});

type Bericht = Record<string, unknown>;
let open: Dom[] = [];
afterEach(() => {
  for (const d of open) d.window.close();
  open = [];
});

/** Laadt de pagina zoals het paneel; `app` antwoordt op een fetch van de pagina. */
async function laad(
  html: string,
  pagina: string,
  opties: {
    bronnen?: Record<string, Antwoord>;
    app?: (b: Bericht) => { status: number; tekst: string };
    beschermd?: string[];
    cookies?: string;
  } = {},
) {
  const berichten: Bericht[] = [];
  const srcdoc = bouwPagina(
    html,
    pagina,
    opties.bronnen ?? {},
    'tok',
    opties.cookies ?? '',
    opties.beschermd ?? [],
  );
  const dom = new JSDOM(srcdoc, {
    runScripts: 'dangerously',
    resources: 'usable',
    url: 'about:srcdoc',
    beforeParse(w) {
      const ww = w as unknown as Record<string, unknown>;
      ww.Headers = Headers;
      ww.Request = Request;
      ww.Response = Response;
      // jsdom eist bij XPath een soort uitkomst, een browser niet (htmx laat hem weg).
      const proto = (w as unknown as { XPathEvaluator: { prototype: unknown } }).XPathEvaluator
        .prototype as {
        createExpression: (...a: unknown[]) => { evaluate: (...a: unknown[]) => unknown };
      };
      const maak = proto.createExpression;
      proto.createExpression = function (this: unknown, ...a: unknown[]) {
        const expr = maak.apply(this, a);
        const evalueer = expr.evaluate;
        expr.evaluate = (ctx, soort, r) => evalueer.call(expr, ctx, soort ?? 0, r ?? null);
        return expr;
      };
      w.addEventListener('message', (e) => {
        const d = e.data as Bericht;
        if (!d || d.source !== BRON || d.type === 'antwoord') return;
        berichten.push(d);
        if (d.type === 'fetch' && opties.app) {
          const a = opties.app(d);
          w.postMessage(
            {
              source: BRON,
              token: 'tok',
              type: 'antwoord',
              id: d.id,
              status: a.status,
              tekst: a.tekst,
              headers: [['content-type', 'text/html']],
            },
            '*',
          );
        }
      });
    },
  });
  open.push(dom);
  await new Promise((r) => dom.window.addEventListener('load', r));
  return { dom, berichten, w: dom.window as unknown as Record<string, unknown> & Window };
}

const wacht = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('metLocatie', () => {
  it('schrijft location om, ook achter window en document', () => {
    expect(metLocatie('location.search')).toBe('__coderius_locatie.search');
    expect(metLocatie('new URLSearchParams(window.location.search)')).toBe(
      'new URLSearchParams(__coderius_locatie.search)',
    );
    expect(metLocatie('document.location.href = "/x"')).toBe('__coderius_locatie.href = "/x"');
  });

  it('laat een eigenschap van iets anders en een sleutel in een object staan', () => {
    expect(metLocatie('kaart.location')).toBe('kaart.location');
    expect(metLocatie('{ location: 1 }')).toBe('{ location: 1 }');
    expect(metLocatie('relocation + locationX')).toBe('relocation + locationX');
    expect(metLocatie('"HX-Location"')).toBe('"HX-Location"');
    // Bekend: in a ? location : b leest de regel location als een sleutel.
    expect(metLocatie('a ? location : b')).toBe('a ? location : b');
  });
});

describe('het adres van de pagina', () => {
  it('een script leest de query van de pagina, ook uit een bestand van de app', async () => {
    const bron =
      'document.getElementById("b").textContent = new URLSearchParams(location.search).get("bericht");';
    const { dom } = await laad(
      '<p id="b"></p><p id="c"></p><script src="/static/js/voorbeeld.js"></script><script>document.getElementById("c").textContent = window.location.pathname;</script>',
      '/gastenboek?bericht=hallo',
      { bronnen: { '/static/js/voorbeeld.js': js(bron) } },
    );
    await wacht();
    expect(dom.window.document.getElementById('b')?.textContent).toBe('hallo');
    expect(dom.window.document.getElementById('c')?.textContent).toBe('/gastenboek');
  });

  it('location.href = … en een onclick gaan naar de app, zoals een klik op een link', async () => {
    const { dom, berichten } = await laad(
      '<button onclick="location.href = \'/uit?x=1\'">Uit</button><script>setTimeout(function(){ location.assign("/b") }, 0)</script>',
      '/a',
    );
    await wacht();
    dom.window.document.querySelector('button')?.click();
    await wacht();
    expect(berichten.filter((b) => b.type === 'ga').map((b) => b.href)).toEqual(['/b', '/uit?x=1']);
  });

  it('een ander domein is een externe link', async () => {
    const { berichten } = await laad(
      '<script>location.href = "https://example.com/"</script>',
      '/',
    );
    await wacht();
    expect(berichten.find((b) => b.type === 'extern')?.href).toBe('https://example.com/');
  });
});

describe('XMLHttpRequest en htmx', () => {
  it('een XHR komt bij de app en geeft zijn antwoord', async () => {
    const { dom, berichten } = await laad(
      `<p id="uit"></p><script>
var x = new XMLHttpRequest();
x.open("POST", "/bericht");
x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
x.onload = function() { document.getElementById("uit").textContent = this.status + " " + this.responseText + " " + this.getResponseHeader("content-type"); };
x.send("naam=Sam");
</script>`,
      '/',
      { app: () => ({ status: 201, tekst: 'opgeslagen' }) },
    );
    await wacht(60);
    const f = berichten.find((b) => b.type === 'fetch');
    expect(f).toMatchObject({
      methode: 'POST',
      href: 'http://localhost:8000/bericht',
      body: 'naam=Sam',
    });
    expect(dom.window.document.getElementById('uit')?.textContent).toBe('201 opgeslagen text/html');
  });

  it('htmx laadt zonder fout, stuurt hx-post naar de app en zet het antwoord in de pagina', async () => {
    const { dom, berichten } = await laad(
      `<form hx-post="/gastenboek" hx-target="#lijst"><input name="naam" value="Sam"><button>Verstuur</button></form>
<ul id="lijst"></ul><script src="/static/htmx/htmx.min.js"></script>`,
      '/static/gastenboek.html',
      {
        bronnen: { '/static/htmx/htmx.min.js': js(HTMX) },
        app: (b) => ({ status: 200, tekst: `<li>${String(b.body)}</li>` }),
      },
    );
    await wacht(60);
    expect(berichten.filter((b) => b.level === 'error')).toEqual([]);
    dom.window.document.querySelector('button')?.click();
    await wacht(200);
    expect(berichten.find((b) => b.type === 'fetch')).toMatchObject({
      methode: 'POST',
      href: 'http://localhost:8000/gastenboek',
    });
    expect(dom.window.document.getElementById('lijst')?.innerHTML).toBe('<li>naam=Sam</li>');
  });
});

describe('document.cookie', () => {
  it('een script kan een HttpOnly-cookie niet overschrijven', async () => {
    const { dom, berichten } = await laad(
      '<script>document.cookie = "sessie_id=nep"; document.cookie = "thema=donker";</script>',
      '/',
      { cookies: '', beschermd: ['sessie_id'] },
    );
    await wacht();
    expect(dom.window.document.cookie).toBe('thema=donker');
    expect(berichten.filter((b) => b.type === 'cookie').map((b) => b.tekst)).toEqual([
      'thema=donker',
    ]);
  });
});
