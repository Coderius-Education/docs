// Elk bericht draagt de id van het veld waar de pagina bij hoort. Er staan
// meerdere velden op een lespagina, en `e.source` vergelijken met de
// contentWindow van de iframe werkt niet altijd: navigeert de leerling naar
// een andere site, dan wisselt Chromium de iframe van proces en is het
// bericht van pagehide al van een "ander" window tegen de tijd dat het
// aankomt. De id zit in de srcDoc en is voor een vreemde pagina onbekend.
/**
 * De regel in de console bij een fout die niemand ving, als JavaScript voor
 * in het voorbeeld: `f` is de fout zelf (`e.error`), `m` de tekst van het
 * event. Chromium zet "Uncaught" en de soort in die tekst, Firefox en Safari
 * niet; de lessen zeggen dat na "Uncaught" altijd de soort staat
 * (inline-onclick). Uit de fout zelf is de regel in elke browser dezelfde.
 * Een `throw 'stop'` gooit geen Error: dan de tekst van het event.
 */
export const FOUT_MELDING =
  "'JavaScript fout: ' + (f !== null && typeof f === 'object' && f.name ? 'Uncaught ' + f.name + ': ' + f.message : m)";

/** Het attribuut op het script met de JavaScript van de leerling. */
const VAN_SCRIPT_JS = 'data-script-js';

/** Het attribuut dat dat script zichzelf geeft zodra het loopt. */
const LOOPT = 'data-loopt';

const CONSOLE_INTERCEPTOR = (veld: string) => `<script>
(function(){
  var veld = ${JSON.stringify(veld)};
  // Alleen de eigen pagina van de leerling draagt dit script; een gevolgde
  // link niet. Zo weet de les dat het voorbeeld zijn eigen pagina toont, en
  // hoort hij het meteen als die pagina verlaten wordt (de leerling klikte
  // op een link): dan komt er een knop om terug te komen. De iframe zelf
  // verraadt niets, want hij heeft een eigen origin.
  window.parent.postMessage({ source: 'code-editor', veld: veld, type: 'eigen' }, '*');
  window.addEventListener('pagehide', function() {
    window.parent.postMessage({ source: 'code-editor', veld: veld, type: 'verlaten' }, '*');
  });
  // Een anker (href="#" of "#boven") of een lege href zou de hele lessite in
  // het voorbeeld laden, want een srcdoc-document erft de basis-URL van de
  // pagina eromheen. Een anker scrolt daarom hier, een lege href herlaadt
  // het voorbeeld: precies wat een browser op een echte pagina doet.
  document.addEventListener('click', function(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (href === '') { e.preventDefault(); window.location.reload(); return; }
    if (href === null || href.charAt(0) !== '#') return;
    e.preventDefault();
    var doel = href.length > 1 ? document.getElementById(href.slice(1)) : null;
    if (doel) { doel.scrollIntoView(); } else if (href.length === 1) { window.scrollTo(0, 0); }
  });
  var send = function(level, args) {
    window.parent.postMessage({
      source: 'code-editor',
      veld: veld,
      type: 'console',
      level: level,
      text: Array.prototype.slice.call(args).map(function(a) {
        if (a === null) return 'null';
        if (a === undefined) return 'undefined';
        if (typeof a === 'object') { try { return JSON.stringify(a, null, 2); } catch(e) { return String(a); } }
        return String(a);
      }).join(' ')
    }, '*');
  };
  ['log', 'warn', 'error', 'info'].forEach(function(m) {
    console[m] = function() { send(m, arguments); };
  });
  // Naast de regel in de console gaat een fout ook als eigen bericht naar
  // het veld: de soort, de tekst en de regel in dit document. Het veld zet
  // daar een melding van boven de code, met de regel in het bestand van de
  // leerling en een link naar de uitleg (fout.ts).
  // Het veld zoekt de regel eerst in de stapel. De regel van het event telt
  // alleen zonder stapel, en alleen als het event over dit document gaat
  // (bron): bij een fout in eval of in een script van een andere site is het
  // een regel van die code, en stond er "regel 2 van index.html" bij een fout
  // die daar niet zat.
  var meldFout = function(fout, regel, bron) {
    var ding = fout !== null && typeof fout === 'object';
    window.parent.postMessage({
      source: 'code-editor',
      veld: veld,
      type: 'fout',
      naam: ding && fout.name ? String(fout.name) : null,
      tekst: ding && fout.message !== undefined ? String(fout.message) : String(fout),
      regel: typeof regel === 'number' && regel > 0 ? regel : null,
      bron: typeof bron === 'string' ? bron : null,
      stapel: ding && fout.stack ? String(fout.stack) : null
    }, '*');
  };
  window.addEventListener('error', function(e) {
    var f = e.error === undefined ? null : e.error;
    var m = e.message;
    var melding = ${FOUT_MELDING};
    send('error', [melding]);
    meldFout(f === null ? m : f, e.lineno, e.filename);
    // Loopt script.js bij het laden vast, dan staat de fout ook rood
    // bovenaan de pagina van de leerling: in een veld zonder Run-knop is er
    // geen melding boven de code. Niet als de browser het script niet kon
    // lezen (een haakje vergeten): dan draaide er niets, en dat was al zo.
    // Het script zegt zelf dat het loopt, met zijn eerste opdracht; aan de
    // soort is het niet te zien, want JSON.parse gooit ook een SyntaxError.
    var script = document.currentScript;
    if (!script || !script.hasAttribute('${LOOPT}') || !document.body) return;
    var pre = document.createElement('pre');
    pre.style.cssText = 'color:red;background:#fff3f3;padding:8px;border:1px solid red;border-radius:4px;margin:0';
    pre.textContent = melding;
    document.body.prepend(pre);
  });
  window.addEventListener('unhandledrejection', function(e) {
    // Zoals de browser het zegt: met de soort, net als bij een gewone fout.
    var r = e.reason;
    var soort = r !== null && typeof r === 'object' && r.name ? r.name + ': ' : '';
    send('error', ['JavaScript fout: Uncaught (in promise) ' + soort + (r && r.message ? r.message : String(r))]);
    meldFout(r, null, null);
  });
  // Het voorbeeld is een gesandboxte iframe met een eigen origin: een toets
  // hierbinnen bereikt het window van de les nooit. Klikt de leerling in zijn
  // eigen pagina en drukt hij dan op Escape, dan gebeurde er niets terwijl de
  // knop "Sluiten (Esc)" beloofde. Daarom melden we die toets zelf.
  window.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    window.parent.postMessage({ source: 'code-editor', veld: veld, type: 'escape' }, '*');
  });
})();
<\/script>`;

// Meldt de hoogte van de inhoud aan het veld eromheen, zodat het voorbeeld
// in de gestapelde vorm kan eindigen waar de inhoud eindigt. body.scrollHeight
// is onafhankelijk van scrollen; de body-marges tellen we er zelf bij op.
const HEIGHT_REPORTER = (veld: string) => `<script>
(function(){
  var veld = ${JSON.stringify(veld)};
  var meld = function() {
    var b = document.body;
    if (!b) return;
    var stijl = getComputedStyle(b);
    var h = Math.ceil(b.scrollHeight + parseFloat(stijl.marginTop) + parseFloat(stijl.marginBottom));
    window.parent.postMessage({ source: 'code-editor', veld: veld, type: 'height', height: h }, '*');
  };
  window.addEventListener('load', meld);
  document.addEventListener('DOMContentLoaded', function() {
    meld();
    if (window.ResizeObserver && document.body) {
      new ResizeObserver(meld).observe(document.body);
    }
  });
})();
<\/script>`;

/**
 * Wat er vóór de JavaScript van de leerling staat: drie regels. Het blok
 * houdt zijn `let` en `const` bij het script, zoals de `try` die er eerst
 * stond; een functie is ook buiten het blok te gebruiken (in een onclick).
 * Op de regel van de accolade zegt het script dat het loopt: zo weet het
 * veld bij een fout of de browser het script kon lezen.
 *
 * Eerst was dit `try { … } catch`. Vergat een leerling een accolade, dan
 * sloot die van het veld zijn functie af en zei de browser "Unexpected token
 * 'catch'", over code die de leerling nooit schreef; met een accolade te
 * veel "Missing catch or finally after try". Een blok geeft de melding van
 * zijn eigen code ("Unexpected end of input", "Unexpected token '}'"). En
 * een fout bij het laden vangt nu niemand: hij komt in het error-event, en
 * dat geeft de regel erbij.
 */
const JS_VOOR = `\n<script ${VAN_SCRIPT_JS}>\n{document.currentScript.setAttribute('${LOOPT}', '');\n`;

/** Wat erna staat: de accolade van het blok. */
const JS_NA = '\n}\n</script>';

/** Een bestand van het oefenveld. */
export type Bestand = 'index.html' | 'style.css' | 'script.js';

/**
 * Een plek in een bestand van de leerling. Zonder regel: de fout hoort bij
 * dat bestand, maar de browser wijst naar de accolade van het veld erna (een
 * accolade vergeten of te veel in script.js).
 */
export interface Plek {
  bestand: Bestand;
  regel: number | null;
}

export interface Gebouwd {
  /** Het document voor het voorbeeld. */
  doc: string;
  /**
   * Bij een regel van het document (vanaf 1, zoals de browser hem bij een
   * fout noemt): de regel in het bestand van de leerling. Null voor een regel
   * die het veld er zelf in zette.
   */
  plek: (docRegel: number) => Plek | null;
}

/** Een stuk van het document: van de leerling (met bestand) of van het veld. */
interface Stuk {
  tekst: string;
  bestand: Bestand | null;
  /** De regel in dat bestand waarop het stuk begint; null: zonder regels. */
  regel: number | null;
}

const eigen = (tekst: string): Stuk => ({ tekst, bestand: null, regel: null });

/**
 * Bouwt het document van het voorbeeld, en onthoudt van elke regel waar hij
 * vandaan komt.
 *
 * De browser noemt bij een fout de regel in het document dat hij kreeg, en
 * dat is niet het bestand van de leerling: boven zijn HTML staan de scripts
 * van het veld, zijn CSS staat op de plek van de `<link>`, en zijn JavaScript
 * onderaan in een blok. Regel 4 van script.js is zo regel 130. Daarom
 * bestaat het document uit stukken die elk weten uit welk bestand ze komen.
 *
 * De stukken worden op hun plek in de HTML gezet met slice, niet met
 * `replace`: daar is `$&` in de CSS of de JavaScript van de leerling een
 * patroon, en stond er dan `</body>` midden in zijn code.
 */
export function bouwDoc(html: string, css: string, js: string, veld = ''): Gebouwd {
  const wijzigingen: { begin: number; eind: number; door: Stuk[] }[] = [];

  // De scripts van het veld komen als allereerste in <head> (altijd, zodat
  // ook een <script> in de HTML de console bereikt).
  const kop = `${CONSOLE_INTERCEPTOR(veld)}\n${HEIGHT_REPORTER(veld)}`;
  const hoofd = html.indexOf('<head>');
  if (hoofd >= 0) {
    const na = hoofd + '<head>'.length;
    wijzigingen.push({ begin: na, eind: na, door: [eigen(`\n${kop}`)] });
  } else {
    wijzigingen.push({ begin: 0, eind: 0, door: [eigen(`${kop}\n`)] });
  }

  // Op de plek van <link rel="stylesheet" ...> komt een <style> met de CSS.
  const link = /<link[^>]*rel=["']stylesheet["'][^>]*\/?>/i.exec(html);
  if (link) {
    wijzigingen.push({
      begin: link.index,
      eind: link.index + link[0].length,
      door: [
        eigen('<style>\n'),
        { tekst: css, bestand: 'style.css', regel: 1 },
        eigen('\n</style>'),
      ],
    });
  }

  // <script src="script.js"> gaat weg (hij blijft in de HTML van de leerling
  // staan, maar laadt hier niets), en de JavaScript komt vlak voor </body>:
  // dan staat de pagina er al, zoals met defer.
  if (js.trim()) {
    const bron = /<script[^>]*src=["']script\.js["'][^>]*(?:\/>|><\/script>)/i.exec(html);
    if (bron) {
      wijzigingen.push({ begin: bron.index, eind: bron.index + bron[0].length, door: [] });
    }
    const code: Stuk = { tekst: js, bestand: 'script.js', regel: 1 };
    // De accolade van het blok: een fout daar is een fout in script.js.
    const na: Stuk = { tekst: JS_NA, bestand: 'script.js', regel: null };
    const slot = html.indexOf('</body>');
    if (slot >= 0) {
      wijzigingen.push({
        begin: slot,
        eind: slot,
        door: [eigen(JS_VOOR), code, na, eigen('\n')],
      });
    } else {
      wijzigingen.push({
        begin: html.length,
        eind: html.length,
        door: [eigen(`\n${JS_VOOR}`), code, na],
      });
    }
  }

  // De HTML in stukken, met de wijzigingen ertussen.
  wijzigingen.sort((a, b) => a.begin - b.begin);
  const stukken: Stuk[] = [];
  let pos = 0;
  let regel = 1;
  const neem = (tot: number) => {
    if (tot > pos) stukken.push({ tekst: html.slice(pos, tot), bestand: 'index.html', regel });
  };
  for (const w of wijzigingen) {
    // Twee wijzigingen die elkaar raken (een <link> in een <head> zonder
    // regeleinde ertussen) blijven in volgorde staan.
    const begin = Math.max(w.begin, pos);
    neem(begin);
    stukken.push(...w.door);
    const eind = Math.max(w.eind, begin);
    regel += html.slice(pos, eind).split('\n').length - 1;
    pos = eind;
  }
  neem(html.length);

  // Van elke regel van het document: het stuk waar zijn eerste teken uit komt.
  const herkomst: (Plek | null)[] = [null];
  let gezet = false;
  for (const stuk of stukken) {
    stuk.tekst.split('\n').forEach((tekst, k) => {
      if (k > 0) {
        herkomst.push(null);
        gezet = false;
      }
      if (!gezet && tekst !== '') {
        if (stuk.bestand) {
          herkomst[herkomst.length - 1] = {
            bestand: stuk.bestand,
            regel: stuk.regel === null ? null : stuk.regel + k,
          };
        }
        gezet = true;
      }
    });
  }

  return {
    doc: stukken.map((stuk) => stuk.tekst).join(''),
    plek: (docRegel) => herkomst[docRegel - 1] ?? null,
  };
}

/** `veld`: de id van het oefenveld; elk bericht uit de pagina draagt hem. */
export function buildDoc(html: string, css: string, js: string, veld = ''): string {
  return bouwDoc(html, css, js, veld).doc;
}
