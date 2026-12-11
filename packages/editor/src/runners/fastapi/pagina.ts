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
function tussenpersoon(
  token: string,
  cookies: string,
  pagina: string,
  beschermd: readonly string[],
): string {
  const adres = SERVER + (pagina.startsWith('/') ? pagina : `/${pagina}`);
  return `<script>
(function(){
  var S = ${JSON.stringify(BRON)}, T = ${JSON.stringify(token)};
  var ADRES = ${JSON.stringify(adres).replace(/</g, '\\u003c')};
  var BESCHERMD = ${JSON.stringify(beschermd).replace(/</g, '\\u003c')};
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
        // Een script kan geen HttpOnly-cookie zetten of overschrijven: de
        // browser negeert het stil.
        if (BESCHERMD.indexOf(naam) >= 0 || /;\\s*httponly\\s*(;|$)/i.test(tekst)) return;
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
  // Het adres van de pagina. Een pagina in een zandbak heeft geen echt adres
  // (about:srcdoc): location.search was leeg, en htmx viel bij het laden om
  // op new URL(…, window.origin). De editor schrijft location in de scripts
  // van de app om naar dit adres (metLocatie), en wat een script ermee doet
  // (location.href = …, reload) gaat naar de app, zoals een klik op een link.
  var plek = new URL(ADRES);
  var ga = function(doel) {
    var naar = new URL(String(doel), plek.href);
    if (naar.origin !== plek.origin) { stuur({ type: 'extern', href: naar.href }); return; }
    if (naar.pathname === plek.pathname && naar.search === plek.search && naar.hash && String(doel).indexOf('#') >= 0) {
      plek.hash = naar.hash;
      var el = document.getElementById(naar.hash.slice(1));
      if (el) el.scrollIntoView();
      return;
    }
    stuur({ type: 'ga', href: naar.pathname + naar.search });
  };
  var locatie = {
    assign: ga, replace: ga,
    reload: function() { stuur({ type: 'ga', href: plek.pathname + plek.search }); },
    toString: function() { return plek.href; }
  };
  ['href', 'origin', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'].forEach(function(k) {
    Object.defineProperty(locatie, k, {
      enumerable: true,
      get: function() { return plek[k]; },
      set: function(w) {
        if (k === 'origin') return;
        // href mag relatief zijn (location.href = '/uit'), een onderdeel niet.
        if (k === 'href') { ga(w); return; }
        var nieuw = new URL(plek.href);
        nieuw[k] = w;
        ga(k === 'hash' ? nieuw.hash : nieuw.href);
      }
    });
  });
  var metLocatie = { configurable: true, get: function() { return locatie; }, set: function(w) { ga(w); } };
  Object.defineProperty(window, '__coderius_locatie', metLocatie);
  // history.pushState met een adres van de app (htmx met hx-push-url) gooit
  // in about:srcdoc een SecurityError. Het adres van de pagina verandert dan
  // alleen hier, zoals in de adresbalk van een browser.
  ['pushState', 'replaceState'].forEach(function(k) {
    var echt = history[k];
    history[k] = function(staat, titel, url) {
      if (url != null) {
        var naar = new URL(String(url), plek.href);
        if (naar.origin === plek.origin) plek = naar;
      }
      try { return echt.call(history, staat, titel); } catch (e) {}
    };
  });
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
  // XMLHttpRequest via dezelfde weg als fetch: htmx gebruikt XHR, en kwam
  // zo niet bij de app. Wat htmx en een les gebruiken: open, send, de
  // headers, de events (ook op upload), timeout, abort, response(Text),
  // responseURL. Synchroon kan niet.
  var NepXHR = function() {
    var xhr = new EventTarget();
    Object.setPrototypeOf(xhr, NepXHR.prototype);
    xhr.readyState = 0; xhr.status = 0; xhr.statusText = '';
    xhr.response = ''; xhr.responseText = ''; xhr.responseURL = ''; xhr.responseType = '';
    xhr.timeout = 0; xhr.withCredentials = false;
    xhr.upload = new EventTarget();
    xhr._kop = {}; xhr._antwoord = null; xhr._sein = null;
    return xhr;
  };
  NepXHR.prototype = Object.create(EventTarget.prototype);
  NepXHR.UNSENT = 0; NepXHR.OPENED = 1; NepXHR.HEADERS_RECEIVED = 2; NepXHR.LOADING = 3; NepXHR.DONE = 4;
  NepXHR.prototype._vuur = function(soort) {
    var ev = new ProgressEvent(soort);
    var h = this['on' + soort];
    if (typeof h === 'function') h.call(this, ev);
    this.dispatchEvent(ev);
  };
  NepXHR.prototype.open = function(methode, adres, async) {
    if (async === false) console.warn('Een synchrone XMLHttpRequest kan in de online editor niet.');
    this._methode = String(methode).toUpperCase();
    this._adres = new URL(String(adres), plek.href).href;
    this._kop = {};
    this.readyState = 1;
    this._vuur('readystatechange');
  };
  NepXHR.prototype.setRequestHeader = function(k, w) {
    var n = String(k).toLowerCase();
    this._kop[n] = this._kop[n] ? this._kop[n] + ', ' + w : String(w);
  };
  NepXHR.prototype.overrideMimeType = function() {};
  NepXHR.prototype.getResponseHeader = function(k) {
    return this._antwoord ? this._antwoord.headers.get(k) : null;
  };
  NepXHR.prototype.getAllResponseHeaders = function() {
    if (!this._antwoord) return '';
    var r = '';
    this._antwoord.headers.forEach(function(w, k) { r += k + ': ' + w + '\\r\\n'; });
    return r;
  };
  NepXHR.prototype.abort = function() {
    if (this._sein) this._sein.abort();
  };
  NepXHR.prototype.send = function(body) {
    var xhr = this, sein = new AbortController(), klok = null, uit = null;
    xhr._sein = sein;
    var einde = function(soort) {
      if (klok) clearTimeout(klok);
      xhr.readyState = 4;
      xhr._vuur('readystatechange');
      xhr._vuur(soort);
      xhr._vuur('loadend');
      xhr.upload.dispatchEvent(new ProgressEvent('loadend'));
    };
    if (xhr.timeout > 0) klok = setTimeout(function() { uit = 'timeout'; sein.abort(); }, xhr.timeout);
    xhr._vuur('loadstart');
    var leeg = xhr._methode === 'GET' || xhr._methode === 'HEAD';
    window.fetch(xhr._adres, {
      method: xhr._methode, headers: xhr._kop, body: leeg ? undefined : body, signal: sein.signal
    }).then(function(r) {
      xhr._antwoord = r;
      xhr.status = r.status; xhr.statusText = r.statusText;
      xhr.responseURL = r.url || xhr._adres;
      xhr.readyState = 2; xhr._vuur('readystatechange');
      return xhr.responseType === 'arraybuffer' || xhr.responseType === 'blob'
        ? r[xhr.responseType === 'blob' ? 'blob' : 'arrayBuffer']()
        : r.text();
    }).then(function(inhoud) {
      if (typeof inhoud === 'string') {
        xhr.responseText = inhoud;
        xhr.response = xhr.responseType === 'json' ? JSON.parse(inhoud || 'null') : inhoud;
      } else {
        xhr.response = inhoud;
      }
      einde('load');
    }).catch(function() {
      xhr.status = 0;
      einde(uit === 'timeout' ? 'timeout' : sein.signal.aborted ? 'abort' : 'error');
    });
  };
  window.XMLHttpRequest = NepXHR;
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
// Een script leest location zoals het in de browser staat. In de pagina van het
// paneel is dat about:srcdoc, en location is niet te vervangen. De editor
// schrijft het daarom om naar het adres van de pagina bij de app
// (__coderius_locatie, in tussenpersoon): window.location, document.location,
// self.location en een kale location. Niet: een eigenschap van iets anders
// (obj.location), en een sleutel in een object ({ location: … }).
const LOCATIE =
  /(^|[^\w$.])(?:(?:window|self|globalThis|document)\s*\.\s*)?location(?![\w$])(?!\s*:(?!:))/g;

/** Een script met location omgeschreven naar het adres van de pagina bij de app. */
export function metLocatie(code: string): string {
  return code.replace(LOCATIE, '$1__coderius_locatie');
}

/** Of een <script> JavaScript is (geen JSON, geen template). */
const isJs = (el: Element) => {
  const soort = (el.getAttribute('type') ?? '').trim().toLowerCase();
  return (
    soort === '' || soort === 'module' || /^(text|application)\/(java|ecma)script$/.test(soort)
  );
};

export function bouwPagina(
  html: string,
  pagina: string,
  bronnen: Readonly<Record<string, Antwoord>>,
  token: string,
  cookies = '',
  beschermd: readonly string[] = [],
): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Een script in de pagina en een onclick="location.href=…" ook.
  for (const el of Array.from(doc.querySelectorAll('script:not([src])'))) {
    if (isJs(el) && el.textContent) el.textContent = metLocatie(el.textContent);
  }
  for (const el of Array.from(doc.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) el.setAttribute(attr.name, metLocatie(attr.value));
    }
  }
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
      const omgeschreven =
        el.tagName === 'SCRIPT' && isJs(el) && bron.tekst !== undefined
          ? { ...bron, tekst: metLocatie(bron.tekst) }
          : bron;
      const data = alsDataUrl(omgeschreven);
      if (data) el.setAttribute('src', data);
    }
  }
  for (const stijl of Array.from(doc.querySelectorAll('style'))) {
    if (stijl.textContent) stijl.textContent = metCssBronnen(stijl.textContent, pagina, bronnen);
  }
  // Voor de pagina zelf is haar adres dat van de app: een relatief adres in
  // een script (new Image().src) wijst dan niet naar de site van de editor.
  // location.href = … in een script van de app gaat via metLocatie naar de
  // app; in een script dat later in de pagina komt (een fragment van htmx)
  // niet: de echte location is in een zandbak niet af te vangen. Een <base>
  // van de leerling gaat voor.
  if (!doc.querySelector('base')) {
    const basis = doc.createElement('base');
    basis.setAttribute('href', SERVER + (pagina.startsWith('/') ? pagina : `/${pagina}`));
    doc.head.prepend(basis);
  }
  return `<!DOCTYPE html>${tussenpersoon(token, cookies, pagina, beschermd)}${doc.documentElement.outerHTML}`;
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
