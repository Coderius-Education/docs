// Singleton Pyodide loader — shared across all components on the page.
//
// Elke site serveert Pyodide zelf, onder <baseUrl>pyodide/ (ook op een
// schoolnetwerk dat CDN's blokkeert; createConfig zet de runtime daar klaar
// uit node_modules, zie packages/shared/config/pyodide-runtime.js). Een site zet het adres met
// setPyodideBaseUrl() in een clientModule, vóór de componenten mounten.
// Er is bewust geen standaard: tot november 2026 viel deze provider stil
// terug op cdn.jsdelivr.net, en een nieuwe cursus die de regel vergat, laadde
// dan zonder dat iemand het merkte van de CDN. Nu geeft getPyodide een fout
// die zegt wat er mist, en pyodide-adres.test.ts eist de regel al vóór de
// build van elke site die deze lader gebruikt.
//
// Welke Pyodide dat is, bepaalt de catalog (`pyodide` in pnpm-workspace.yaml):
// dit bestand noemt geen versie. Alleen play noemt er een, in
// sites/informatica/play/src/components/CodeRunner/engine.js, voor de
// cachesleutel van zijn service worker; pyodide-kopie.test.ts houdt die gelijk.
import { vraag } from '@coderius/shared/dialoog';
import type { Tekening } from './Tekening/tekening';
import { TURTLE_PY } from './turtle/module';

let pyodideBaseUrl: string | null = null;

export function setPyodideBaseUrl(url: string): void {
  // Normaliseer naar een trailing slash zodat `${base}pyodide.js` klopt.
  pyodideBaseUrl = url.endsWith('/') ? url : `${url}/`;
}

/**
 * Het adres van een bestand naast de runtime (`<baseUrl>pyodide/<naam>`), voor
 * wat een runner zelf ophaalt: een pakket van PyPI dat niet in de lock van
 * Pyodide staat. Gooit als de site geen adres zette.
 */
export function pyodideAdres(naam: string): string {
  if (!pyodideBaseUrl) throw new Error(GEEN_PYODIDE_ADRES);
  return `${pyodideBaseUrl}${naam}`;
}

/** De melding als een site vergat te zeggen waar zijn Pyodide staat. */
export const GEEN_PYODIDE_ADRES =
  'Geen adres voor Pyodide: roep setPyodideBaseUrl(`${siteConfig.baseUrl}pyodide/`) aan in een clientModule van de site (zie src/pyodide-setup.ts van de python-cursus).';

// Minimale vorm van de geladen Pyodide-instantie — er is geen officieel
// @types/pyodide-pakket hier; dit dekt precies wat runPython/runPythonStream
// en de componenten die pyodide doorgeven daadwerkelijk aanroepen.
export interface PyodideInterface {
  runPython(code: string, options?: { filename?: string }): unknown;
  runPythonAsync(code: string, options?: { globals?: unknown }): Promise<unknown>;
  loadPackage(packages: string[]): Promise<void>;
  setStdout(options?: { batched: (text: string) => void }): void;
  setStderr(options?: { batched: (text: string) => void }): void;
  setStdin(options?: { stdin: () => string }): void;
  // Optioneel: de nagemaakte Pyodides in de tests hebben het niet.
  registerJsModule?(name: string, module: object): void;
}

interface WindowWithPyodide extends Window {
  loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInterface>;
}

let pyodidePromise: Promise<PyodideInterface> | null = null;

export type PyodideLoader = () => Promise<PyodideInterface>;
let pyodideLoader: PyodideLoader | null = null;

/**
 * Alleen voor tests: vervang het laden via een <script>-tag door een eigen
 * loader (bijv. het pyodide-npm-pakket in node). In de browser blijft dit
 * ongebruikt; getPyodide() laadt dan zoals altijd vanaf pyodideBaseUrl.
 */
export function setPyodideLoader(loader: PyodideLoader | null): void {
  pyodideLoader = loader;
  pyodidePromise = null;
}

/** De melding als een bestand van Pyodide niet aankomt. */
export const PYODIDE_KWAM_NIET_AAN =
  'Python kon niet geladen worden: een bestand kwam niet aan. Controleer je internetverbinding en probeer het opnieuw.';

/**
 * Laat het laden falen als de wasm niet aankomt. Pyodide vangt die fout zelf,
 * schrijft hem naar de console en geeft daarna nooit meer antwoord: het veld
 * bleef voor altijd op "Python laden…" staan, tot je de pagina herlaadde. De
 * wasm gaat door WebAssembly.instantiateStreaming; dat kijkt hier zolang mee.
 */
function metWasmFout<T>(laad: () => Promise<T>): Promise<T> {
  const echt = typeof WebAssembly === 'undefined' ? undefined : WebAssembly.instantiateStreaming;
  if (!echt) return laad();
  return new Promise<T>((ok, nee) => {
    WebAssembly.instantiateStreaming = (bron, imports) => {
      const poging = echt.call(WebAssembly, bron, imports);
      poging.catch(nee);
      return poging;
    };
    laad().then(ok, nee);
  }).finally(() => {
    WebAssembly.instantiateStreaming = echt;
  });
}

export function getPyodide(): Promise<PyodideInterface> {
  if (pyodidePromise) return pyodidePromise;

  const poging = (async () => {
    if (pyodideLoader) return await pyodideLoader();
    const basis = pyodideBaseUrl;
    if (!basis) throw new Error(GEEN_PYODIDE_ADRES);
    // Only add script tag once
    if (!(window as WindowWithPyodide).loadPyodide) {
      const script = document.createElement('script');
      script.src = `${basis}pyodide.js`;
      script.async = true;
      await new Promise<void>((res, rej) => {
        script.onload = () => res();
        script.onerror = () => {
          script.remove();
          rej(new Error(PYODIDE_KWAM_NIET_AAN));
        };
        document.head.appendChild(script);
      });
    }
    const loadPyodide = (window as WindowWithPyodide).loadPyodide;
    if (!loadPyodide) throw new Error('Pyodide script loaded but window.loadPyodide is missing');
    try {
      return await metWasmFout(() => loadPyodide({ indexURL: basis }));
    } catch (oorzaak) {
      // Wat Pyodide gooit, zegt een leerling niets ("Failed to fetch"), en is
      // soms geen Error: in de uitvoer stond dan "[object Object]".
      console.error('Pyodide laden mislukt:', oorzaak);
      throw new Error(PYODIDE_KWAM_NIET_AAN, { cause: oorzaak });
    }
  })();
  pyodidePromise = poging;
  // Mislukt het laden, dan mag de volgende aanroep opnieuw proberen. Dit
  // stond eerst als catch in de async-functie zelf, en dan liep het fout bij
  // een fout vóór de eerste await (geen adres, een loader die meteen gooit):
  // die catch zette pyodidePromise op null nog vóór de toewijzing hierboven,
  // die daarna de afgewezen promise bewaarde. Elke volgende poging kreeg dan
  // dezelfde fout, tot je de pagina herlaadde.
  poging.catch(() => {
    if (pyodidePromise === poging) pyodidePromise = null;
  });
  return poging;
}

/** Waar een fout op neerkomt: voor de melding boven het veld (FoutMelding). */
export interface Fout {
  /** De fout zelf: de laatste regel van de traceback. */
  tekst: string;
  /** De soort (`NameError`), of null als de regel er geen noemt. */
  soort: string | null;
  /** De regel in de code van de leerling, of null als die er niet bij staat. */
  regel: number | null;
}

/**
 * Haalt uit een traceback van Python de regel in de code van de leerling en
 * de fout zelf. Null als er niets in staat.
 */
export function foutVan(raw: string): Fout | null {
  const lines = raw.split('\n');

  // Extract the last line number from a <exec> frame
  let lineNumber: string | null = null;
  for (const line of lines) {
    const match = line.match(/File "<exec>", line (\d+)/);
    if (match) {
      lineNumber = match[1];
    }
  }

  // De fout zelf: de eerste regel zonder inspringing na de laatste
  // "Traceback". Eerst telde alleen een regel met een naam op Error,
  // Exception of Warning, van onderaf gezocht: bij een eigen fout
  // (`class TeJong(Exception)`) won dan een eerdere regel, en noemde de
  // melding de fout die de leerling net had afgevangen.
  let errorLine = '';
  const laatste = lines.lastIndexOf('Traceback (most recent call last):');
  for (let i = laatste + 1; laatste >= 0 && i < lines.length; i++) {
    if (!lines[i].trim() || /^\s/.test(lines[i])) continue;
    errorLine = lines[i].trim();
    break;
  }

  // Extract the error line (e.g. "NameError: name 'x' is not defined")
  // It's the last non-empty line that looks like "ErrorType: message"
  for (let i = lines.length - 1; !errorLine && i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (trimmed && /^[A-Z]\w*(Error|Exception|Warning)/.test(trimmed)) {
      errorLine = trimmed;
      break;
    }
  }

  if (!errorLine) {
    // Fallback: use the last non-empty line
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim()) {
        errorLine = lines[i].trim();
        break;
      }
    }
  }

  if (!errorLine) return null;
  const soort = /^([A-Za-z_][\w.]*)(?::|$)/.exec(errorLine);
  return {
    tekst: errorLine,
    soort: soort ? soort[1] : null,
    regel: lineNumber ? Number(lineNumber) : null,
  };
}

/**
 * De fout voor de melding boven het veld, of null als er geen melding hoort.
 * Alleen een fout van Python zelf telt: kan Pyodide niet laden (een
 * schoolnetwerk dat het bestand tegenhoudt), dan stond er "Er ging iets mis:
 * Kan … niet laden" met links naar de uitleg van foutmeldingen, bij code die
 * nooit gedraaid had. En een programma dat zichzelf stopt (sys.exit(),
 * exit()), heeft geen fout gemaakt.
 */
export function foutVoorMelding(raw: string): Fout | null {
  if (!raw.includes('Traceback (most recent call last):')) return null;
  const fout = foutVan(raw);
  return fout && fout.soort !== 'SystemExit' ? fout : null;
}

/**
 * Format a Python traceback into a student-friendly error message.
 * Example output: "Fout op regel 3\nNameError: naam 'x' is niet gedefinieerd"
 */
export function filterTraceback(raw: string): string {
  const fout = foutVan(raw);
  if (!fout) return raw;
  return fout.regel ? `Fout op regel ${fout.regel}\n${fout.tekst}` : fout.tekst;
}

// `input()` in de browser. Pyodide draait op de hoofdthread en input() is
// synchroon: Python wacht op het antwoord. Een eigen venster (dialoog.ts) is
// asynchroon, en daar kan Python alleen op wachten met JSPI (stack switching,
// run_sync). Chrome en Edge hebben dat sinds versie 137. Waar het ontbreekt
// (Safari, oudere browsers), vraagt input() het met window.prompt; iets
// anders kan de browser dan niet. Ook dan staat de vraag van het programma in
// dat venster, en komt het antwoord achter de vraag in de uitvoer: eerst kwam
// er twee keer "Invoer (input):" zonder vraag, en wist een leerling met twee
// input()-regels niet welke vraag welke was.
// Zo lang stond er in totaal een prompt() open, in ms. Die houdt alles tegen tot
// de leerling antwoordt, en dat is geen rekentijd van zijn programma
// (bewaking.ts van de editor).
let gewachtOpInvoer = 0;
export const wachttijdInvoer = (): number => gewachtOpInvoer;

function vraagDirect(tekst: string): string {
  const begin = performance.now();
  const answer = window.prompt(tekst || 'Je programma wacht op invoer.');
  gewachtOpInvoer += performance.now() - begin;
  return answer === null ? '' : answer;
}

// Stdin blijft voor wie sys.stdin zelf leest.
function promptStdin(): string {
  return vraagDirect('');
}

// Vervangt builtins.input door een versie die het eigen venster gebruikt als
// run_sync kan, en anders window.prompt met de vraag erin. Onder een eigen bestandsnaam, zodat de Stapper deze functie
// niet als leerlingcode opneemt. Het antwoord komt, zoals in een terminal,
// achter de vraag in de uitvoer te staan.
export const INVOER_PY = `
import builtins
from pyodide.ffi import can_run_sync, run_sync
from coderius_invoer import vraag as _coderius_vraag, vraag_direct as _coderius_vraag_direct

def _coderius_input(prompt=""):
    tekst = str(prompt)
    if can_run_sync():
        antwoord = run_sync(_coderius_vraag(tekst))
    else:
        antwoord = _coderius_vraag_direct(tekst)
    print(tekst + antwoord)
    return antwoord

builtins.input = _coderius_input
`;

function vraagInvoer(tekst: string): Promise<string> {
  return vraag(tekst || 'Je programma wacht op invoer.', {
    titel: 'Invoer voor je programma',
    bevestigLabel: 'Invoeren',
    annuleerLabel: 'Leeg laten',
    ruw: true,
  }).then((antwoord) => antwoord ?? '');
}

const metEigenInvoer = new WeakSet<PyodideInterface>();

// Zet input() klaar voor een run: het eigen venster waar dat kan, stdin als
// terugval. Het vervangen van builtins.input gebeurt één keer per Pyodide.
function zetInvoer(pyodide: PyodideInterface): void {
  pyodide.setStdin({ stdin: promptStdin });
  if (metEigenInvoer.has(pyodide) || !pyodide.registerJsModule) return;
  pyodide.registerJsModule('coderius_invoer', { vraag: vraagInvoer, vraag_direct: vraagDirect });
  pyodide.runPython(INVOER_PY, { filename: '<coderius-invoer>' });
  metEigenInvoer.add(pyodide);
}

// `import turtle` in de speeltuin: Pyodide heeft geen Tk, dus zetten we vóór
// elke run onze eigen module klaar (zie turtle/module.ts). Elke run krijgt een
// verse module, zodat een tekening niet doorloopt in de volgende run of de
// volgende oefening. Alleen wie erom vraagt (`turtle: true`, de speeltuin van
// de python-cursus) krijgt hem: de editor en de algoritmes tekenen niets, en
// daar blijft `import turtle` een ModuleNotFoundError. Code zonder het woord
// turtle krijgt hem ook niet: dat scheelt werk bij elke gewone oefening.
export function zetTurtle(pyodide: PyodideInterface, code: string, aan = false): void {
  pyodide.runPython("import sys as _coderius_sys\n_coderius_sys.modules.pop('turtle', None)");
  if (!aan || !/\bturtle\b/.test(code)) return;
  pyodide.runPython(`
import sys as _coderius_sys, types as _coderius_types
_coderius_turtle = _coderius_types.ModuleType('turtle')
exec(compile(${JSON.stringify(TURTLE_PY)}, '<turtle>', 'exec'), _coderius_turtle.__dict__)
_coderius_sys.modules['turtle'] = _coderius_turtle
del _coderius_turtle
`);
}

/**
 * De tekening van de laatste run, of null als die niets met turtle deed. Kan
 * de tekening niet gelezen worden (de leerling heeft de module overschreven,
 * of er zit iets in dat geen JSON is), dan ook null: de uitvoer van de run
 * mag daar niet onder lijden.
 */
export function haalTekening(pyodide: PyodideInterface): Tekening | null {
  try {
    const ruw = pyodide.runPython(`
import sys as _coderius_sys
_coderius_t = _coderius_sys.modules.get('turtle')
_coderius_t._coderius_tekening() if hasattr(_coderius_t, '_coderius_tekening') else ''
`);
    if (typeof ruw !== 'string' || ruw === '') return null;
    const tekening = JSON.parse(ruw) as Tekening;
    return Array.isArray(tekening?.gebeurtenissen) && tekening.gebeurtenissen.length > 0
      ? tekening
      : null;
  } catch {
    return null;
  }
}

/** Voor elke run: zet `turtle` op true om `import turtle` te laten werken. */
export interface RunOpties {
  turtle?: boolean;
  /**
   * Bij een fout van Python: waar hij op neerkomt (foutVan). De tekst van de
   * fout staat ook in de uitvoer; hiermee kan een veld er een melding met
   * uitleg boven zetten.
   */
  onFout?: (fout: Fout) => void;
}

export interface RunPythonStreamOptions {
  onStdout: (text: string) => void;
  onStderr: (text: string) => void;
  // Optionele namespace (PyProxy van een dict) zodat een aanroeper elke run
  // met schone globals kan starten.
  globals?: unknown;
  turtle?: boolean;
}

export interface RunPythonStreamResult {
  ok: boolean;
  // Leerlingvriendelijke foutmelding (zie filterTraceback), alleen bij ok=false.
  error?: string;
  // De traceback zoals Python hem gaf, alleen bij ok=false: voor een runner
  // met meer bestanden, die het bestand van de fout wil noemen (foutInProject).
  ruw?: string;
}

/**
 * De fout van een project met meer bestanden: de laatste stap in de code van
 * de leerling, in het startbestand (`<exec>`) of in een bestand van het
 * project. filterTraceback kent alleen het startbestand: een fout in een
 * bestand dat `main.py` importeert, heette "Fout op regel 2" (de
 * importregel), zonder het bestand waar hij zat.
 */
export function foutInProject(
  raw: string,
  projectMap = '/home/pyodide/',
): { tekst: string; bestand: string | null; regel: number | null } | null {
  const fout = foutVan(raw);
  if (!fout) return null;
  let bestand: string | null = null;
  let regel: number | null = null;
  for (const line of raw.split('\n')) {
    const stap = /^\s*File "([^"]+)", line (\d+)/.exec(line);
    if (!stap) continue;
    if (stap[1] === '<exec>') {
      bestand = null;
      regel = Number(stap[2]);
    } else if (stap[1].startsWith(projectMap)) {
      bestand = stap[1].slice(projectMap.length);
      regel = Number(stap[2]);
    }
  }
  // Een fout over meer regels (een ValidationError van pydantic noemt eronder
  // welk veld niet klopt) houdt die regels: zonder stond er alleen "2
  // validation errors for Boek".
  const lines = raw.split('\n');
  const laatste = lines.lastIndexOf('Traceback (most recent call last):');
  let vervolg = '';
  for (let i = laatste + 1; laatste >= 0 && i < lines.length; i++) {
    if (!lines[i].trim() || /^\s/.test(lines[i])) continue;
    vervolg = lines
      .slice(i + 1)
      .join('\n')
      .trimEnd();
    break;
  }
  return { tekst: vervolg.trim() ? `${fout.tekst}\n${vervolg}` : fout.tekst, bestand, regel };
}

/**
 * Voert Python uit met live gestreamde output: onStdout/onStderr worden per
 * regel aangeroepen terwijl het programma draait (in plaats van één gebufferde
 * string achteraf, zoals runPython). Voor `input()`, zie zetInvoer.
 */
export async function runPythonStream(
  pyodide: PyodideInterface,
  code: string,
  { onStdout, onStderr, globals, turtle }: RunPythonStreamOptions,
): Promise<RunPythonStreamResult> {
  // `batched` krijgt complete regels aangeleverd, zonder newline.
  pyodide.setStdout({ batched: (text: string) => onStdout(`${text}\n`) });
  pyodide.setStderr({ batched: (text: string) => onStderr(`${text}\n`) });
  zetInvoer(pyodide);
  zetTurtle(pyodide, code, turtle);

  try {
    await pyodide.runPythonAsync(code, globals ? { globals } : undefined);
    return { ok: true };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    return { ok: false, error: filterTraceback(raw), ruw: raw };
  } finally {
    pyodide.setStdout();
    pyodide.setStderr();
    pyodide.setStdin();
  }
}

export interface StapVariabele {
  naam: string;
  soort: string;
  waarde: string;
}

/** Eén scope binnen een stap: de globale ruimte of een functie die openstaat. */
export interface StapFrame {
  naam: string;
  variabelen: StapVariabele[];
}

export interface Stap {
  regel: number;
  gebeurtenis: string;
  frames: StapFrame[];
  /** Hoeveel tekens er op dit moment geprint waren; snijpunt in `uitvoer`. */
  uitvoerTot: number;
  /** Hoeveel turtle-gebeurtenissen er op dit moment waren; snijpunt in `tekening`. */
  tekenTot?: number;
}

export interface Opname {
  stappen: Stap[];
  uitvoer: string;
  /** True als de opname op de stappenlimiet is gestopt (meestal een oneindige lus). */
  afgekapt: boolean;
  fout: { soort: string; bericht: string; regel: number | null } | null;
  /** De turtle-tekening van de hele run, als de code turtle gebruikte. */
  tekening?: Tekening | null;
}

/**
 * Neemt de uitvoering op in plaats van hem alleen te draaien: per stap het
 * regelnummer, de openstaande scopes met hun variabelen, en hoever de uitvoer
 * op dat moment was. De UI bladert daarna door die opname.
 *
 * De leerlingcode gaat als Python-stringliteral mee. JSON.stringify levert een
 * literal die Python net zo leest als JavaScript, dus er valt niets te escapen.
 */
/**
 * Neemt de uitvoering van `code` op. `voorwerk` is code die de les al
 * klaarzet (de verborgen code van een runner): die draait vooraf, onder een
 * eigen bestandsnaam zodat de opnemer hem niet volgt, en zijn namen blijven
 * uit de variabelenlijst van de leerling.
 */
export async function tracePython(
  pyodide: PyodideInterface,
  code: string,
  voorwerk?: string,
  { turtle }: RunOpties = {},
): Promise<Opname> {
  const { RECORDER } = await import('./trace/recorder');

  zetInvoer(pyodide);
  zetTurtle(pyodide, `${voorwerk ?? ''}\n${code}`, turtle);

  try {
    const ruw = (await pyodide.runPythonAsync(
      `${RECORDER}\n_stapper_neem_op(${JSON.stringify(code)}, ${voorwerk ? JSON.stringify(voorwerk) : 'None'})`,
    )) as string;
    return JSON.parse(ruw) as Opname;
  } catch (err) {
    // Hier komen we alleen als de opnemer zelf omvalt; een fout ín de
    // leerlingcode vangt hij op en levert hij als `fout` terug.
    const raw = err instanceof Error ? err.message : String(err);
    return {
      stappen: [],
      uitvoer: '',
      afgekapt: false,
      fout: { soort: 'Fout', bericht: filterTraceback(raw), regel: null },
    };
  } finally {
    pyodide.setStdin();
  }
}

// Een verse module __main__ voor één run van runPython, en de weg terug. De
// echte __main__ is die van pyodide.globals; die moet na afloop terug, want
// Pyodide zelf en de helpers hierboven draaien daarin. Hij wordt één keer
// bewaard: start een tweede oefening terwijl de eerste nog op input() wacht,
// dan staat de verse module van de eerste in sys.modules, en die mag niet als
// "de oude" blijven hangen.
const VERSE_MAIN_PY = `
import sys as _coderius_sys, types as _coderius_types
if '_coderius_echte_main' not in globals():
    _coderius_echte_main = _coderius_sys.modules['__main__']
_coderius_sys.modules['__main__'] = _coderius_types.ModuleType('__main__')
_coderius_sys.modules['__main__'].__dict__
`;

const OUDE_MAIN_PY = `
_coderius_sys.modules['__main__'] = _coderius_echte_main
`;

/**
 * Een verse module __main__ voor één run: geeft zijn globals terug (een
 * PyProxy van een dict) om aan runPythonAsync of runPythonStream mee te geven,
 * en zet hem zolang in sys.modules. Sluit af met sluitVerseMain. Een lege dict
 * alleen is niet genoeg: dan vindt pickle een klasse van de leerling niet.
 */
export function openVerseMain(pyodide: PyodideInterface): { destroy?: () => void } | undefined {
  return pyodide.runPython(VERSE_MAIN_PY) as { destroy?: () => void } | undefined;
}

/** Ruimt de globals van openVerseMain op en zet de echte __main__ terug. */
export function sluitVerseMain(
  pyodide: PyodideInterface,
  namespace: { destroy?: () => void } | undefined,
): void {
  namespace?.destroy?.();
  pyodide.runPython(OUDE_MAIN_PY);
}

export async function runPython(
  pyodide: PyodideInterface,
  code: string,
  { turtle, onFout }: RunOpties = {},
): Promise<string> {
  pyodide.runPython(`
import sys
from io import StringIO
sys.stdout = StringIO()
sys.stderr = StringIO()
`);
  // Zelfde input()-gedrag als runPythonStream; anders leest input() hier van
  // de standaard-stdin van Pyodide en krijgt de leerling geen vraag te zien.
  zetInvoer(pyodide);
  zetTurtle(pyodide, code, turtle);

  // Elke run begint met lege globals. Pyodide is één instantie per pagina, dus
  // zonder eigen namespace bleef een variabele van de vorige run bestaan, ook
  // die van een andere oefening op dezelfde pagina: code die een variabele
  // gebruikte voor hij hem maakte, werkte dan toch. De run krijgt een verse
  // module __main__, die zolang ook in sys.modules staat: met alleen een lege
  // dict vond pickle een klasse van de leerling niet meer ("attribute lookup
  // on __main__ failed"). input() zit in builtins en blijft gewoon werken.
  const namespace = openVerseMain(pyodide);

  let didError = false;
  let jsError = '';
  try {
    await pyodide.runPythonAsync(code, namespace ? { globals: namespace } : undefined);
  } catch (err) {
    didError = true;
    jsError = err instanceof Error ? err.message : String(err);
  } finally {
    sluitVerseMain(pyodide, namespace);
  }

  // sys.stdout.getvalue()/sys.stderr.getvalue() zijn Python str's; Pyodide
  // converteert die automatisch naar JS strings.
  const stdout = pyodide.runPython('sys.stdout.getvalue()') as string;
  const stderr = pyodide.runPython('sys.stderr.getvalue()') as string;

  pyodide.runPython(`
sys.stdout = sys.__stdout__
sys.stderr = sys.__stderr__
`);
  pyodide.setStdin();

  // Een Python-fout zet Pyodide als traceback in het omgeleide stderr. Valt
  // Pyodide zélf om, dan blijft stderr leeg en zit de melding alleen in de
  // JS-fout; zonder die terugval zag de leerling een lege uitvoer.
  const foutTekst = stderr || jsError;
  if (didError && foutTekst) {
    const fout = foutVoorMelding(foutTekst);
    if (fout) onFout?.(fout);
    const filtered = filterTraceback(foutTekst);
    return (stdout ? `${stdout}\n` : '') + filtered;
  }

  return stdout + (stderr ? `\n${stderr}` : '');
}
