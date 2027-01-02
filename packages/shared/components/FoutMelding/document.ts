import type { Plek } from './web';

// Het document van het voorbeeld, zoals het oefenveld van web en een
// website-project in de Online Editor het allebei bouwen: de HTML van de
// leerling, met zijn CSS en JavaScript en de scripts van de editor op hun plek.
// Elk had hier een eigen kopie van. Wat verschilt staat in hun eigen
// buildDoc.ts: welke bestanden er zijn, en waar ze komen.

/**
 * De regel in de console bij een fout die niemand ving, als JavaScript voor in
 * het voorbeeld: `f` is de fout zelf (`e.error`), `m` de tekst van het event.
 * Chromium zet "Uncaught" en de soort in die tekst, Firefox en Safari niet; de
 * lessen zeggen dat na "Uncaught" altijd de soort staat (inline-onclick). Uit de
 * fout zelf is de regel in elke browser dezelfde. Een `throw 'stop'` gooit geen
 * Error: dan de tekst van het event.
 */
export const FOUT_MELDING =
  "'JavaScript fout: ' + (f !== null && typeof f === 'object' && f.name ? 'Uncaught ' + f.name + ': ' + f.message : m)";

/**
 * JavaScript voor in het voorbeeld dat `send(niveau, argumenten)` en
 * `meldFout(fout, regel, bron)` maakt, en wat de pagina naar de console schrijft
 * of in een Promise laat mislukken doorstuurt.
 *
 * Naast de regel in de console gaat een fout ook als eigen bericht: de soort, de
 * tekst, de regel in dit document en de stapel. De editor zet daar een melding
 * van boven de code, met de regel in het bestand van de leerling. Die zoekt hij
 * eerst in de stapel. De regel van het event telt alleen zonder stapel, en
 * alleen als het event over dit document gaat (`bron`): bij een fout in eval of
 * in een script van een andere site is het een regel van die code.
 *
 * @param kop waaraan de editor zijn eigen berichten herkent, als eigenschappen
 *   van een object: `source: 'code-editor', veld: veld`
 */
export const berichten = (kop: string): string => `
  var send = function(level, args) {
    window.parent.postMessage({
      ${kop},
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
  var meldFout = function(fout, regel, bron) {
    var ding = fout !== null && typeof fout === 'object';
    window.parent.postMessage({
      ${kop},
      type: 'fout',
      naam: ding && fout.name ? String(fout.name) : null,
      tekst: ding && fout.message !== undefined ? String(fout.message) : String(fout),
      regel: typeof regel === 'number' && regel > 0 ? regel : null,
      bron: typeof bron === 'string' ? bron : null,
      stapel: ding && fout.stack ? String(fout.stack) : null
    }, '*');
  };
  window.addEventListener('unhandledrejection', function(e) {
    // Zoals de browser het zegt: met de soort, net als bij een gewone fout.
    var r = e.reason;
    var soort = r !== null && typeof r === 'object' && r.name ? r.name + ': ' : '';
    send('error', ['JavaScript fout: Uncaught (in promise) ' + soort + (r && r.message ? r.message : String(r))]);
    meldFout(r, null, null);
  });`;

/** Een stuk van het document: van een bestand van de leerling, of van de editor. */
export interface Stuk {
  tekst: string;
  bestand: string | null;
  /** De regel in dat bestand waarop het stuk begint; null: zonder regels. */
  regel: number | null;
}

/** Een stuk dat de editor erin zet. */
export const eigen = (tekst: string): Stuk => ({ tekst, bestand: null, regel: null });

/** Van `begin` tot `eind` in de HTML komt `door`; is dat dezelfde plek, dan ertussen. */
export interface Wijziging {
  begin: number;
  eind: number;
  door: Stuk[];
}

export interface Gebouwd {
  /** Het document voor het voorbeeld. */
  doc: string;
  /**
   * Bij een regel van het document (vanaf 1, zoals de browser hem bij een fout
   * noemt): de regel in het bestand van de leerling, of null voor een regel die
   * de editor erin zette.
   */
  plek: (docRegel: number) => Plek | null;
}

/**
 * Zet de wijzigingen op hun plek in de HTML, en onthoudt van elke regel uit welk
 * bestand hij komt. De browser noemt bij een fout de regel in het document, en
 * dat is niet het bestand van de leerling: bovenaan staan de scripts van de
 * editor, zijn CSS staat op de plek van de `<link>`, en zijn JavaScript onderaan.
 * Regel 4 van script.js is zo regel 130.
 *
 * Met slice, niet met `replace`: daar is `$&` in de CSS of de JavaScript van de
 * leerling een patroon, en stond er dan `</body>` midden in zijn code.
 *
 * @param bestand de naam van het HTML-bestand
 */
export function voegSamen(html: string, bestand: string, wijzigingen: Wijziging[]): Gebouwd {
  // Bij dezelfde plek gaat een invoeging voor een vervanging. Twee wijzigingen
  // die elkaar raken, blijven in volgorde staan.
  const opVolgorde = [...wijzigingen].sort(
    (a, b) => a.begin - b.begin || a.eind - a.begin - (b.eind - b.begin),
  );
  const stukken: Stuk[] = [];
  let pos = 0;
  let regel = 1;
  const neem = (tot: number) => {
    if (tot > pos) stukken.push({ tekst: html.slice(pos, tot), bestand, regel });
  };
  for (const w of opVolgorde) {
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
      if (gezet || tekst === '') return;
      gezet = true;
      if (stuk.bestand)
        herkomst[herkomst.length - 1] = {
          bestand: stuk.bestand,
          regel: stuk.regel === null ? null : stuk.regel + k,
        };
    });
  }
  return {
    doc: stukken.map((stuk) => stuk.tekst).join(''),
    plek: (docRegel) => herkomst[docRegel - 1] ?? null,
  };
}
