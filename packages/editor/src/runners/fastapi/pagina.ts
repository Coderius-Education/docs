// Een HTML-antwoord van de app als pagina in het paneel. De pagina staat in
// een iframe zonder adres (srcdoc, in een zandbak): een link, een stylesheet
// of een fetch naar /items komt daar niet bij de app uit. Daarom haalt de
// editor de stylesheets, scripts en plaatjes van de app zelf op en zet ze in
// de pagina, en meldt een script in de pagina elke klik op een link, elk
// formulier en elke fetch aan de editor, die het verzoek naar de app stuurt.

import type { Antwoord } from './verzoek';
import { kop } from './verzoek';

export const BRON = 'coderius-fastapi';

/** Het adres dat de app van zichzelf denkt te hebben (scope.server in server.ts). */
const SERVER = 'http://localhost:8000';
const EIGEN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

/**
 * Een adres uit de pagina als pad voor de app, of null als het ergens anders
 * heen wijst (een andere site, een data:-adres, een anker).
 */
export function eigenPad(adres: string | null, pagina: string): string | null {
  if (adres === null) return null;
  const kaal = adres.trim();
  if (kaal === '' || kaal.startsWith('#')) return null;
  let doel: URL;
  try {
    doel = new URL(kaal, SERVER + (pagina.startsWith('/') ? pagina : `/${pagina}`));
  } catch {
    return null;
  }
  if (!EIGEN.test(doel.origin)) return null;
  return doel.pathname + doel.search;
}

const HULPBRONNEN = 'link[rel~="stylesheet"][href], script[src], img[src]';

const adresVan = (el: Element) => el.getAttribute(el.tagName === 'LINK' ? 'href' : 'src');

/** De paden van stylesheets, scripts en plaatjes die de pagina bij de app haalt. */
export function hulpbronnen(html: string, pagina: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const uit = new Set<string>();
  for (const el of Array.from(doc.querySelectorAll(HULPBRONNEN))) {
    const pad = eigenPad(adresVan(el), pagina);
    if (pad) uit.add(pad);
  }
  return [...uit];
}

function alsDataUrl(antwoord: Antwoord): string | null {
  const soort = (kop(antwoord, 'content-type') ?? 'application/octet-stream').split(';')[0];
  if (antwoord.base64 !== undefined) return `data:${soort};base64,${antwoord.base64}`;
  if (antwoord.tekst !== undefined) {
    return `data:${soort};charset=utf-8,${encodeURIComponent(antwoord.tekst)}`;
  }
  return null;
}

// Het script in de pagina. Het staat vóór alles van de leerling, zodat ook
// een fetch in zijn eerste script al bij de app uitkomt.
function tussenpersoon(token: string): string {
  return `<script>
(function(){
  var S = ${JSON.stringify(BRON)}, T = ${JSON.stringify(token)};
  var stuur = function(b) { b.source = S; b.token = T; window.parent.postMessage(b, '*'); };
  var tekst = function(args) {
    return Array.prototype.slice.call(args).map(function(a) {
      if (a === null) return 'null';
      if (a === undefined) return 'undefined';
      if (typeof a === 'object') { try { return JSON.stringify(a, null, 2); } catch(e) { return String(a); } }
      return String(a);
    }).join(' ');
  };
  ['log', 'warn', 'error', 'info'].forEach(function(m) {
    console[m] = function() { stuur({ type: 'console', level: m, text: tekst(arguments) }); };
  });
  window.addEventListener('error', function(e) {
    stuur({ type: 'console', level: 'error', text: 'JavaScript fout: ' + e.message });
  });
  window.addEventListener('unhandledrejection', function(e) {
    var r = e.reason;
    stuur({ type: 'console', level: 'error', text: 'JavaScript fout: ' + (r && r.message ? r.message : String(r)) });
  });
  var extern = function(href) {
    return /^[a-z][a-z0-9+.-]*:/i.test(href) && !/^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?(\\/|$)/i.test(href) || href.indexOf('//') === 0;
  };
  document.addEventListener('click', function(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    e.preventDefault();
    if (href.charAt(0) === '#') {
      var doel = href.length > 1 ? document.getElementById(href.slice(1)) : null;
      if (doel) { doel.scrollIntoView(); } else if (href.length === 1) { window.scrollTo(0, 0); }
      return;
    }
    stuur({ type: extern(href) ? 'extern' : 'ga', href: href });
  });
  document.addEventListener('submit', function(e) {
    if (e.defaultPrevented) return;
    var f = e.target;
    e.preventDefault();
    stuur({
      type: 'formulier',
      methode: (f.getAttribute('method') || 'get').toUpperCase(),
      href: f.getAttribute('action') || '',
      data: new URLSearchParams(new FormData(f, e.submitter)).toString()
    });
  });
  var wacht = {}, teller = 0, echt = window.fetch;
  window.fetch = function(input, init) {
    var href = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (extern(href)) return echt.apply(window, arguments);
    init = init || {};
    var headers = [];
    new Headers(init.headers || {}).forEach(function(w, k) { headers.push([k, w]); });
    var id = ++teller;
    return new Promise(function(klaar) {
      wacht[id] = klaar;
      stuur({
        type: 'fetch', id: id, href: href, headers: headers,
        methode: (init.method || 'GET').toUpperCase(),
        body: typeof init.body === 'string' ? init.body : null
      });
    });
  };
  window.addEventListener('message', function(e) {
    var d = e.data;
    if (!d || d.source !== S || d.token !== T || d.type !== 'antwoord' || !wacht[d.id]) return;
    var klaar = wacht[d.id];
    delete wacht[d.id];
    var leeg = d.status === 204 || d.status === 304;
    klaar(new Response(leeg ? null : d.tekst, { status: d.status, headers: d.headers }));
  });
})();
</script>`;
}

/**
 * De pagina voor het iframe: het HTML-antwoord met de hulpbronnen van de app
 * erin gezet en het script dat links, formulieren en fetch doorgeeft.
 * `bronnen` zijn de antwoorden op de paden uit hulpbronnen(); een hulpbron
 * die de app niet gaf (404), blijft staan zoals hij stond.
 */
export function bouwPagina(
  html: string,
  pagina: string,
  bronnen: Readonly<Record<string, Antwoord>>,
  token: string,
): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of Array.from(doc.querySelectorAll(HULPBRONNEN))) {
    const pad = eigenPad(adresVan(el), pagina);
    const bron = pad ? bronnen[pad] : undefined;
    if (!bron || bron.status !== 200) continue;
    if (el.tagName === 'LINK' && bron.tekst !== undefined) {
      const stijl = doc.createElement('style');
      stijl.textContent = bron.tekst.replace(/<\/style/gi, '<\\/style');
      el.replaceWith(stijl);
    } else if (el.tagName === 'SCRIPT' && bron.tekst !== undefined) {
      el.removeAttribute('src');
      // Een </script> in de code zou het script in de pagina afbreken.
      el.textContent = bron.tekst.replace(/<\/script/gi, '<\\/script');
    } else if (el.tagName === 'IMG') {
      const data = alsDataUrl(bron);
      if (data) el.setAttribute('src', data);
    }
  }
  return `<!DOCTYPE html>${tussenpersoon(token)}${doc.documentElement.outerHTML}`;
}

/** Een bericht van de pagina aan de editor. */
export type Bericht =
  | { type: 'console'; level: string; text: string }
  | { type: 'ga'; href: string }
  | { type: 'extern'; href: string }
  | { type: 'formulier'; methode: string; href: string; data: string }
  | {
      type: 'fetch';
      id: number;
      href: string;
      methode: string;
      headers: [string, string][];
      body: string | null;
    };

/** Leest een bericht van de pagina; null als het er geen van deze pagina is. */
export function leesBericht(data: unknown, token: string): Bericht | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.source !== BRON || d.token !== token || typeof d.type !== 'string') return null;
  if (!['console', 'ga', 'extern', 'formulier', 'fetch'].includes(d.type)) return null;
  return d as unknown as Bericht;
}

/**
 * Het verzoek dat een formulier stuurt. Met GET staan de velden in de query,
 * anders in de body, zoals een browser het doet.
 */
export function formulierVerzoek(
  methode: string,
  pad: string,
  data: string,
): { methode: string; pad: string; headers?: [string, string][]; body?: string } {
  if (methode === 'GET') {
    const kaal = pad.split('?')[0];
    return { methode, pad: data ? `${kaal}?${data}` : kaal };
  }
  return {
    methode,
    pad,
    headers: [['content-type', 'application/x-www-form-urlencoded']],
    body: data,
  };
}
