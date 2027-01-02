/**
 * SharedRunner — one iframe per page that hosts a single Pyodide instance.
 *
 * All PygbagRunners on the same page route their "▶ Speel" clicks through
 * this module. The iframe initialises once (Pyodide + packages + play
 * bootstrap), then handles every run via postMessage. Subsequent runs skip
 * the 5+ second Pyodide init entirely.
 *
 * The iframe lives at `position: fixed` and is repositioned to overlay the
 * active PygbagRunner's slot when running. When idle it hides off-screen.
 */
import { buildSharedRunnerSrcDoc } from '../CodeRunner/engine';
import { beantwoordWielen } from '../CodeRunner/wielen';
import { knip } from '../PygbagRunner/maat';
import { routeerBericht } from './routeer';

// --- Module-level singleton state ---
let iframe = null;
let scheduledCodes = [];
let scheduleTimer = null;
let pyodideReady = false;
let messageListenerAttached = false;
// Is het venster geladen? Een bericht dat eerder gaat, komt nergens aan; de run
// wacht dan hier. Alleen de laatste: een nieuwe run of Stop vervangt hem.
let geladen = false;
let wachtend = null;
let currentOwner = null; // { id, slotEl, listeners }
let nextRequestId = 1;
let currentRequestId = null; // id van de run die de iframe nu bezit
let trackingHandler = null;
let trackingFrame = 0;
let laatsteStand = '';

function isBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/**
 * PygbagRunners call this at mount with their code. We coalesce all codes
 * within a 250ms window into a single iframe init so the iframe sees the
 * union of packages it might ever need on this page.
 */
export function schedule(code) {
  if (!isBrowser()) return;
  if (iframe) return; // already initialised
  scheduledCodes.push(code);
  if (scheduleTimer) clearTimeout(scheduleTimer);
  scheduleTimer = setTimeout(() => {
    if (iframe) return;
    initIframe(scheduledCodes);
    scheduledCodes = [];
  }, 250);
}

function initIframe(codes) {
  iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('title', 'Speeltuin');
  // Bewust zonder allow-same-origin: alle informatica-cursussen delen één
  // origin, en leerlingcode hoort niet bij hun opslag te kunnen. De wheels
  // komen via deze pagina (zie wielen.js en handleMessage).
  iframe.setAttribute('sandbox', 'allow-scripts allow-downloads');
  iframe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;border:0;visibility:hidden;pointer-events:none;z-index:9999;background:#1a1a2e;';
  iframe.srcdoc = buildSharedRunnerSrcDoc(codes);
  iframe.addEventListener('load', () => {
    geladen = true;
    const bericht = wachtend;
    wachtend = null;
    if (bericht) stuur(bericht);
  });
  document.body.appendChild(iframe);

  if (!messageListenerAttached) {
    window.addEventListener('message', handleMessage);
    messageListenerAttached = true;
  }
}

/** Een run of stop naar het venster, of in de wacht tot het geladen is. */
function stuur(bericht) {
  if (geladen) iframe.contentWindow.postMessage(bericht, '*');
  else wachtend = bericht.type === 'run' ? bericht : null;
}

function handleMessage(e) {
  if (!iframe || e.source !== iframe.contentWindow) return;
  if (!e.data || !e.data.type) return;
  if (beantwoordWielen(e, iframe.contentWindow)) return;

  const { type } = e.data;

  if (type === 'iframe-ready') {
    pyodideReady = true;
    return;
  }

  // All other messages belong to a run; routeer.js drops anything that is
  // not from the run currently owning the iframe (e.g. output of a run that
  // was preempted by another runner).
  if (!currentOwner) return;
  const besluit = routeerBericht(e.data, currentRequestId);
  if ('negeer' in besluit) return;
  const handlers = currentOwner.listeners || {};
  if (besluit.type === 'stdout') handlers.onStdout?.(besluit.tekst);
  else if (besluit.type === 'stderr') handlers.onStderr?.(besluit.tekst);
  else if (besluit.type === 'done') handlers.onDone?.();
  else if (besluit.type === 'error') handlers.onError?.(besluit.tekst, besluit.fataal);
}

/**
 * De vakken om het spel die zelf schuiven (een open oplossing in een
 * les-tabblad), en de navbar. Welke dat zijn, verandert zelden; het venster
 * volgt zijn vak elk beeld. Daarom zoekt het ze niet elk beeld opnieuw op
 * (dat was de stijl van elke voorouder van het vak, zestig keer per seconde
 * naast het spel), maar bij het begin en daarna twee keer per seconde.
 */
/** @type {{ slot: Element | null, vakken: Element[], navbar: Element | null, beeld: number }} */
let klemmen = { slot: null, vakken: [], navbar: null, beeld: 0 };
const KLEMMEN_OM_DE = 30;
function klemmenVan(slotEl) {
  const vers = klemmen.slot !== slotEl || klemmen.beeld % KLEMMEN_OM_DE === 0;
  if (vers) {
    const vakken = [];
    for (let el = slotEl.parentElement; el && el !== document.body; el = el.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(el);
      if (overflowX !== 'visible' || overflowY !== 'visible') vakken.push(el);
    }
    klemmen = { slot: slotEl, vakken, navbar: document.querySelector('.navbar'), beeld: 0 };
  }
  klemmen.beeld += 1;
  return klemmen;
}

/**
 * Waar het vak van het spel binnen moet blijven: elk vak eromheen dat zelf
 * schuift, en het scherm onder de navbar.
 */
function vakkenOm(slotEl) {
  const { vakken, navbar } = klemmenVan(slotEl);
  const top = navbar ? Math.max(0, navbar.getBoundingClientRect().bottom) : 0;
  return [
    ...vakken.map((el) => el.getBoundingClientRect()),
    { top, bottom: window.innerHeight, left: 0, right: window.innerWidth },
  ];
}

/**
 * Position the iframe to perfectly overlay the slot of the active runner.
 * Uses position:fixed so we re-position on scroll/resize.
 */
function positionOverSlot(slotEl) {
  if (!iframe || !slotEl) return;
  const rect = slotEl.getBoundingClientRect();
  // Een vak zonder maten: zijn tabblad of uitklapblok is dicht.
  const deel = knip(rect, vakkenOm(slotEl));
  // Ook als het vak er wel is maar niet te zien: in een les-tabblad staat de
  // tip of de oplossing er dan voor (PygbagRunner). Het spel draait door.
  const verborgen = getComputedStyle(slotEl).visibility === 'hidden';
  if (rect.width === 0 || rect.height === 0 || deel.weg || verborgen) {
    laatsteStand = '';
    iframe.style.visibility = 'hidden';
    iframe.style.pointerEvents = 'none';
    return;
  }
  const stand = `${rect.top}|${rect.left}|${rect.width}|${rect.height}|${deel.boven}|${deel.rechts}|${deel.onder}|${deel.links}`;
  if (stand === laatsteStand) return;
  laatsteStand = stand;
  iframe.style.top = `${rect.top}px`;
  iframe.style.left = `${rect.left}px`;
  iframe.style.width = `${rect.width}px`;
  iframe.style.height = `${rect.height}px`;
  iframe.style.clipPath = `inset(${deel.boven}px ${deel.rechts}px ${deel.onder}px ${deel.links}px)`;
  iframe.style.visibility = 'visible';
  iframe.style.pointerEvents = 'auto';
  iframe.removeAttribute('aria-hidden');
}

function hideIframe() {
  if (!iframe) return;
  laatsteStand = '';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.width = '0';
  iframe.style.height = '0';
}

// Het vak van het spel verschuift ook zonder dat er gescrold wordt: een tip
// die opengaat, een veld dat zich in een les-tabblad aan het scherm aanpast,
// een console die een regel krijgt. Alleen naar scroll en resize luisteren
// liet het spel dan op de oude plek staan, over de tekst eronder heen.
// Daarom kijkt het elk beeld waar zijn vak staat, zolang er een spel draait;
// scrollen en een andere maat van het venster ziet het daarmee ook.
function startTracking(slotEl) {
  stopTracking();
  klemmen = { slot: null, vakken: [], navbar: null, beeld: 0 };
  trackingHandler = () => positionOverSlot(slotEl);
  const volg = () => {
    if (!trackingHandler) return;
    trackingHandler();
    trackingFrame = requestAnimationFrame(volg);
  };
  trackingFrame = requestAnimationFrame(volg);
}
function stopTracking() {
  if (!trackingHandler) return;
  cancelAnimationFrame(trackingFrame);
  trackingHandler = null;
}

/**
 * Run user code in the shared iframe. If another runner currently owns the
 * iframe, that run is stopped first and the iframe is reparented to the new
 * owner's slot.
 */
export function requestRun({ ownerId, slotEl, code, mode, lineOffset, ingevoegd, listeners }) {
  if (!isBrowser()) return null;
  // Een klik binnen een kwart seconde na het laden is sneller dan schedule.
  if (!iframe) {
    clearTimeout(scheduleTimer);
    initIframe([...scheduledCodes, code]);
    scheduledCodes = [];
  }

  // Switch owner. The stop carries the old run's id, so its 'stopped' (and
  // any trailing stdout) is dropped by routeer.js instead of landing in the
  // new owner's console.
  if (currentOwner && currentOwner.id !== ownerId) {
    stuur({ type: 'stop', requestId: currentRequestId });
    if (currentOwner.listeners?.onPreempted) {
      currentOwner.listeners.onPreempted();
    }
  }

  currentOwner = { id: ownerId, slotEl, listeners };
  laatsteStand = '';
  positionOverSlot(slotEl);
  startTracking(slotEl);
  // Zonder focus bleef die na een klik op ▶ in de pagina: een pijltje of een
  // spatie scrolde dan de pagina, en het spel kreeg de toets niet. Zonder
  // scrollen: de runner staat al in beeld, de pagina hoort niet te verspringen.
  iframe.focus({ preventScroll: true });

  const requestId = nextRequestId++;
  currentRequestId = requestId;
  stuur({
    type: 'run',
    requestId,
    code,
    mode,
    lineOffset: lineOffset || 0,
    ingevoegd: ingevoegd || [],
  });
  return requestId;
}

/**
 * Stop the current run if this owner currently holds the iframe.
 * If another owner has since claimed it, this is a no-op.
 */
export function stop(ownerId) {
  if (!iframe || !currentOwner || currentOwner.id !== ownerId) return;
  stuur({ type: 'stop', requestId: currentRequestId });
  hideIframe();
  stopTracking();
  currentOwner = null;
}

export function isReady() {
  return pyodideReady;
}
