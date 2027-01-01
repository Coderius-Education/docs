/**
 * De spelerpagina in de browser: één zandbak-iframe met Pyodide, play en
 * pygame-ce (dezelfde srcdoc als de speeltuinen, buildSharedRunnerSrcDoc), en
 * een postMessage-verbinding met de editor die deze pagina in een iframe zet.
 * De regels staan in protocol.js; zie daar ook waarom.
 *
 * Een programma met een eigen lus (pygame) keert nooit terug, en de reset van
 * play kan het niet stoppen. Stopt de leerling zo'n programma, of start hij
 * opnieuw terwijl het nog loopt, dan komt er een nieuwe zandbak: dat kost een
 * paar seconden, maar het oude spel is dan echt weg.
 */
import { buildSharedRunnerSrcDoc, ensureAsync } from '../CodeRunner/engine';
import { beantwoordWielen } from '../CodeRunner/wielen';
import { VAN_EDITOR, VAN_SPELER, isVertrouwd, maakRun, netteMelding } from './protocol';

/**
 * @param {HTMLElement} vak waar de zandbak in komt
 * @returns {() => void} opruimen
 */
export function startSpeler(vak) {
  const ouder = window.parent !== window ? window.parent : null;
  let ouderOrigin = null;
  let zandbak = null;
  let geladen = Promise.resolve();
  let runId = null; // de run van de editor die nu draait
  let entry = 'main.py';
  let omhuld = false; // het startbestand staat in ensureAsync (alleen pygame)
  let klaar = true; // de vorige run is teruggekeerd (play) of er was geen

  const zeg = (type, extra) => {
    if (!ouder || !ouderOrigin) return;
    ouder.postMessage({ bron: VAN_SPELER, type, ...extra }, ouderOrigin);
  };

  function nieuweZandbak() {
    zandbak?.remove();
    zandbak = document.createElement('iframe');
    zandbak.title = 'Je spel';
    // Zoals in de lessen: zonder allow-same-origin kan de code van de
    // leerling niet bij de opslag van de cursussen (zie wielen.js).
    zandbak.setAttribute('sandbox', 'allow-scripts allow-downloads');
    zandbak.style.cssText = 'border:0;width:100%;height:100%;display:block;background:#1a1a2e;';
    const eigen = zandbak;
    geladen = new Promise((ok) => eigen.addEventListener('load', () => ok(), { once: true }));
    zandbak.srcdoc = buildSharedRunnerSrcDoc(['import play']);
    vak.appendChild(zandbak);
    klaar = true;
  }

  function vanZandbak(e) {
    if (!zandbak || e.source !== zandbak.contentWindow) return;
    if (beantwoordWielen(e, zandbak.contentWindow)) return;
    const d = e.data;
    if (!d || typeof d.type !== 'string') return;
    if (d.type === 'iframe-ready') {
      zeg('gereed');
      return;
    }
    // Alles daarna hoort bij een run; van een eerdere run niet doorgeven.
    if (runId === null || d.requestId !== runId) return;
    if (d.type === 'stdout') zeg('uitvoer', { id: runId, tekst: d.text });
    else if (d.type === 'stderr')
      zeg('fout', { id: runId, tekst: netteMelding(d.text, entry, omhuld) });
    else if (d.type === 'run-done') klaar = true;
    else if (d.type === 'error') {
      klaar = true;
      zeg('fout', { id: runId, tekst: `${netteMelding(d.message, entry, omhuld)}\n`, einde: true });
    }
  }

  async function draai(bericht) {
    const run = maakRun(bericht.bestanden, bericht.entry, ensureAsync);
    if ('fout' in run) {
      zeg('fout', { id: bericht.id, tekst: `${run.fout}\n`, einde: true });
      return;
    }
    if (!klaar) nieuweZandbak();
    runId = bericht.id;
    entry = bericht.entry;
    omhuld = run.mode === 'pygame';
    klaar = false;
    await geladen;
    if (runId !== bericht.id) return; // intussen opnieuw gestart of gestopt
    zandbak.contentWindow.postMessage(
      {
        type: 'run',
        requestId: runId,
        code: run.code,
        mode: run.mode,
        lineOffset: run.lineOffset,
        ingevoegd: run.ingevoegd,
        bestanden: run.bestanden,
      },
      '*',
    );
    // De toetsen horen bij het spel, niet bij de editor.
    zandbak.focus();
  }

  function stop(bericht) {
    const oud = runId;
    runId = null;
    if (!klaar) nieuweZandbak();
    else if (oud !== null) zandbak.contentWindow.postMessage({ type: 'stop', requestId: oud }, '*');
    zeg('gestopt', { id: bericht.id });
  }

  function vanEditor(e) {
    if (!ouder || e.source !== ouder || !isVertrouwd(e.origin, window.location.origin)) return;
    const d = e.data;
    if (!d || d.bron !== VAN_EDITOR || typeof d.type !== 'string') return;
    ouderOrigin = e.origin;
    if (d.type === 'hallo') zeg('hallo');
    else if (d.type === 'run') void draai(d);
    else if (d.type === 'stop') stop(d);
  }

  const luister = (e) => {
    vanZandbak(e);
    vanEditor(e);
  };
  window.addEventListener('message', luister);
  nieuweZandbak();
  return () => {
    window.removeEventListener('message', luister);
    zandbak?.remove();
    zandbak = null;
  };
}
