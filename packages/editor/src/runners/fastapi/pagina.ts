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

export function alsDataUrl(antwoord: Antwoord): string | null {
  const soort = (kop(antwoord, 'content-type') ?? 'application/octet-stream').split(';')[0];
  if (antwoord.base64 !== undefined) return `data:${soort};base64,${antwoord.base64}`;
  if (antwoord.tekst !== undefined) {
    return `data:${soort};charset=utf-8,${encodeURIComponent(antwoord.tekst)}`;
  }
  return null;
}

const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/g;

/**
 * De paden van de app waar een stylesheet naar wijst met url(...): een
 * achtergrond, een lettertype. Relatief aan de stylesheet zelf, zoals in een
 * browser.
 */
export function cssVerwijzingen(css: string, cssPad: string): string[] {
  const uit = new Set<string>();
  for (const m of css.matchAll(CSS_URL)) {
    const pad = eigenPad(m[1] ?? m[2] ?? m[3], cssPad);
    if (pad) uit.add(pad);
  }
  return [...uit];
}

/** Zet de bestanden van de app in de stylesheet, als data-adres. */
function metCssBronnen(
  css: string,
  cssPad: string,
  bronnen: Readonly<Record<string, Antwoord>>,
): string {
  return css.replace(CSS_URL, (heel, a, b, c) => {
    const pad = eigenPad(a ?? b ?? c, cssPad);
    const bron = pad ? bronnen[pad] : undefined;
    const data = bron && bron.status === 200 ? alsDataUrl(bron) : null;
    return data ? `url("${data}")` : heel;
  });
}

// Het script in de pagina. Het staat vóór alles van de leerling, zodat ook
// een fetch in zijn eerste script al bij de app uitkomt.
function tussenpersoon(token: string, cookies: string): string {
  return `<script>
(function(){
  var S = ${JSON.stringify(BRON)}, T = ${JSON.stringify(token)};
  var stuur = function(b) { b.source = S; b.token = T; window.parent.postMessage(b, '*'); };
  // document.cookie gooit in een zandbak een SecurityError. Hier leest een
  // script de cookies van de app (zonder HttpOnly), en wat het zet, gaat naar
  // de editor, die het bij het volgende verzoek meestuurt.
  var koekjes = ${JSON.stringify(cookies).replace(/</g, '\\u003c')};
  try {
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function() { return koekjes; },
      set: function(tekst) {
        tekst = String(tekst);
        var paar = tekst.split(';')[0], naam = paar.split('=')[0].trim();
        var rest = koekjes.split('; ').filter(function(k) { return k && k.split('=')[0] !== naam; });
        if (!/max-age\\s*=\\s*(0|-)|expires\\s*=\\s*thu, 01 jan 1970/i.test(tekst)) rest.push(paar.trim());
        koekjes = rest.join('; ');
        stuur({ type: 'cookie', tekst: tekst });
      }
    });
  } catch (e) {}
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
  var eigen = /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?(\\/|$)/i;
  var extern = function(href) {
    return /^[a-z][a-z0-9+.-]*:/i.test(href) && !eigen.test(href) || href.indexOf('//') === 0;
  };
  document.addEventListener('click', function(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    // javascript: is code van de leerling, geen adres.
    if (/^javascript:/i.test(href)) return;
    e.preventDefault();
    if (href.charAt(0) === '#') {
      var doel = href.length > 1 ? document.getElementById(href.slice(1)) : null;
      if (doel) { doel.scrollIntoView(); } else if (href.length === 1) { window.scrollTo(0, 0); }
      return;
    }
    stuur({ type: extern(href) ? 'extern' : 'ga', href: href });
  });
  // Een formulier, met de knop waarmee het verstuurd is: die kan een eigen
  // adres en methode hebben (formaction, formmethod).
  var verzend = function(f, knop) {
    var van = function(naam, eigen) {
      return (knop && knop.getAttribute(eigen)) || f.getAttribute(naam) || '';
    };
    // Een formulier kent alleen get en post: method="delete" is voor een
    // browser een GET, en de app antwoordt dan 405. Hier ging er een echte
    // DELETE, en werkte iets wat thuis niet werkt.
    stuur({
      type: 'formulier',
      methode: van('method', 'formmethod').toLowerCase() === 'post' ? 'POST' : 'GET',
      href: van('action', 'formaction'),
      data: new URLSearchParams(knop ? new FormData(f, knop) : new FormData(f)).toString()
    });
  };
  var isDialoog = function(f, knop) {
    return ((knop && knop.getAttribute('formmethod')) || f.getAttribute('method') || '').toLowerCase() === 'dialog';
  };
  document.addEventListener('submit', function(e) {
    // method="dialog" sluit een <dialog>; dat is geen verzoek.
    if (e.defaultPrevented || isDialoog(e.target, e.submitter)) return;
    e.preventDefault();
    verzend(e.target, e.submitter);
  });
  // form.submit() vanuit JavaScript geeft geen submit-event.
  HTMLFormElement.prototype.submit = function() { verzend(this, null); };
  // XMLHttpRequest (en dus htmx) komt hier niet bij de app: alleen fetch is
  // doorgegeven. Zonder melding mislukte zo'n verzoek stil.
  var xhrOpen = XMLHttpRequest.prototype.open, gemeld = false;
  XMLHttpRequest.prototype.open = function(methode, adres) {
    if (!gemeld && !extern(String(adres))) {
      gemeld = true;
      stuur({ type: 'console', level: 'warn', text: 'XMLHttpRequest (ook htmx) komt in de online editor niet bij je app. Gebruik fetch.' });
    }
    return xhrOpen.apply(this, arguments);
  };
  var wacht = {}, teller = 0, echt = window.fetch;
  var LEEG = { 101: 1, 103: 1, 204: 1, 205: 1, 304: 1 };
  window.fetch = function(input, init) {
    var verzoek = input instanceof Request ? input : null;
    var href = verzoek ? verzoek.url : String(input);
    if (extern(href)) return echt.apply(window, arguments);
    init = init || {};
    var headers = new Headers(init.headers || (verzoek ? verzoek.headers : {}));
    var methode = (init.method || (verzoek ? verzoek.method : 'GET')).toUpperCase();
    var body = init.body;
    var klaar = Promise.resolve(null);
    if (typeof body === 'string') {
      // Een browser zet er zelf text/plain bij. Zonder content-type las
      // FastAPI de body als JSON: JSON.stringify zonder de header werkte
      // hier, en gaf thuis 422.
      if (!headers.has('content-type')) headers.set('content-type', 'text/plain;charset=UTF-8');
      klaar = Promise.resolve(body);
    } else if (body instanceof URLSearchParams || body instanceof FormData) {
      // Zoals een browser: de velden van het formulier, gecodeerd.
      if (!headers.has('content-type')) headers.set('content-type', 'application/x-www-form-urlencoded');
      klaar = Promise.resolve(new URLSearchParams(body).toString());
    } else if (body == null && verzoek && methode !== 'GET' && methode !== 'HEAD') {
      klaar = verzoek.clone().text();
    } else if (body != null) {
      // Een Blob of een buffer: als tekst. Zonder dit viel de body stil weg.
      if (body instanceof Blob && body.type && !headers.has('content-type')) headers.set('content-type', body.type);
      klaar = new Response(body).text();
    }
    var sein = init.signal || (verzoek ? verzoek.signal : null);
    var gestopt = function() { return new DOMException('The user aborted a request.', 'AbortError'); };
    if (sein && sein.aborted) return Promise.reject(gestopt());
    return klaar.then(function(tekstBody) {
      var lijst = [];
      headers.forEach(function(w, k) { lijst.push([k, w]); });
      var id = ++teller;
      return new Promise(function(goed, fout) {
        wacht[id] = { goed: goed, fout: fout };
        // Een AbortController: het antwoord dat nog komt, telt niet meer.
        if (sein) sein.addEventListener('abort', function() {
          if (wacht[id]) { delete wacht[id]; fout(gestopt()); }
        });
        stuur({ type: 'fetch', id: id, href: href, headers: lijst, methode: methode, body: tekstBody });
      });
    });
  };
  // Een plaatje dat een script later in de pagina zet (innerHTML na een
  // fetch): de editor haalde alleen op wat bij het laden in de HTML stond, en
  // het adres van de pagina is niet echt. Zo'n plaatje gaat alsnog via de
  // editor naar de app.
  var haalBeeld = function(img) {
    var src = img.getAttribute('src');
    if (!src || /^(data|blob|about|javascript):/i.test(src) || extern(src) || img.__gehaald === src) return;
    img.__gehaald = src;
    window.fetch(src).then(function(r) { return r.ok ? r.blob() : null; }).then(function(blob) {
      if (!blob || img.getAttribute('src') !== src) return;
      var lezer = new FileReader();
      lezer.onload = function() { img.__gehaald = lezer.result; img.setAttribute('src', lezer.result); };
      lezer.readAsDataURL(blob);
    }).catch(function() {});
  };
  new MutationObserver(function(lijst) {
    lijst.forEach(function(m) {
      if (m.type === 'attributes') { if (m.target.tagName === 'IMG') haalBeeld(m.target); return; }
      Array.prototype.forEach.call(m.addedNodes, function(n) {
        if (n.nodeType !== 1) return;
        if (n.tagName === 'IMG') haalBeeld(n);
        if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('img[src]'), haalBeeld);
      });
    });
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  window.addEventListener('message', function(e) {
    var d = e.data;
    if (!d || d.source !== S || d.token !== T || d.type !== 'antwoord' || !wacht[d.id]) return;
    var klaar = wacht[d.id];
    delete wacht[d.id];
    var body = null;
    if (!LEEG[d.status]) {
      body = d.tekst;
      if (typeof d.base64 === 'string') {
        // Een plaatje of ander bestand: de bytes zelf, niet als tekst.
        var ruw = atob(d.base64);
        body = new Uint8Array(ruw.length);
        for (var i = 0; i < ruw.length; i++) body[i] = ruw.charCodeAt(i);
      }
    }
    try {
      klaar.goed(new Response(body, { status: d.status, headers: d.headers }));
    } catch (e) {
      // Een status die een browser niet kent (onder de 200, boven de 599):
      // de fetch mislukt, in plaats van nooit terug te komen.
      klaar.fout(new TypeError('Failed to fetch'));
    }
  });
})();
</script>`;
}

/**
 * De pagina voor het iframe: het HTML-antwoord met de hulpbronnen van de app
 * erin gezet en het script dat links, formulieren en fetch doorgeeft.
 * `bronnen` zijn de antwoorden op de paden uit hulpbronnen() en
 * cssVerwijzingen(); een hulpbron die de app niet gaf (404), blijft staan
 * zoals hij stond.
 */
export function bouwPagina(
  html: string,
  pagina: string,
  bronnen: Readonly<Record<string, Antwoord>>,
  token: string,
  cookies = '',
): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of Array.from(doc.querySelectorAll(HULPBRONNEN))) {
    const pad = eigenPad(adresVan(el), pagina);
    const bron = pad ? bronnen[pad] : undefined;
    if (!pad || !bron) continue;
    if (bron.status !== 200) {
      // De app gaf dit bestand niet (een tikfout in het pad: 404). Bleef het
      // adres staan, dan haalde de browser het via de <base> bij de echte
      // localhost:8000: draait daar thuis de server van de leerling, dan
      // kreeg de pagina alsnog een stylesheet, van een andere versie van zijn
      // project. Het element blijft, zonder iets om te laden.
      const attr = el.tagName === 'LINK' ? 'href' : 'src';
      el.setAttribute('data-adres', el.getAttribute(attr) ?? '');
      el.setAttribute(attr, 'data:,');
      continue;
    }
    if (el.tagName === 'LINK' && bron.tekst !== undefined) {
      const stijl = doc.createElement('style');
      stijl.textContent = metCssBronnen(bron.tekst, pad, bronnen).replace(
        /<\/style/gi,
        '<\\/style',
      );
      // Een stylesheet voor de printer blijft voor de printer.
      const media = el.getAttribute('media');
      if (media) stijl.setAttribute('media', media);
      el.replaceWith(stijl);
    } else if (el.tagName === 'SCRIPT' || el.tagName === 'IMG') {
      // Een script blijft een script met een src: defer, async en
      // type="module" doen alleen dan wat de les zegt. Als tekst in de pagina
      // draaide een script met defer in de <head> vóór de <body> er was.
      const data = alsDataUrl(bron);
      if (data) el.setAttribute('src', data);
    }
  }
  for (const stijl of Array.from(doc.querySelectorAll('style'))) {
    if (stijl.textContent) stijl.textContent = metCssBronnen(stijl.textContent, pagina, bronnen);
  }
  // Voor de pagina zelf is haar adres dat van de app: een relatief adres in
  // een script (new Image().src, location.href) wijst dan niet naar de site
  // van de editor. Bij de app komt zo'n adres niet uit: location.href = ...
  // is in een zandbak niet af te vangen (de Navigation API meldt het daar
  // niet, in Chromium geprobeerd). Een <base> van de leerling gaat voor.
  if (!doc.querySelector('base')) {
    const basis = doc.createElement('base');
    basis.setAttribute('href', SERVER + (pagina.startsWith('/') ? pagina : `/${pagina}`));
    doc.head.prepend(basis);
  }
  return `<!DOCTYPE html>${tussenpersoon(token, cookies)}${doc.documentElement.outerHTML}`;
}

/** Een bericht van de pagina aan de editor. */
export type Bericht =
  | { type: 'console'; level: string; text: string }
  | { type: 'ga'; href: string }
  | { type: 'extern'; href: string }
  | { type: 'cookie'; tekst: string }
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
  if (!['console', 'ga', 'extern', 'formulier', 'fetch', 'cookie'].includes(d.type)) return null;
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
