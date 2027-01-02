import { acceptCompletion, completionStatus } from '@codemirror/autocomplete';
import { indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { indentUnit } from '@codemirror/language';
import { type Extension, Prec } from '@codemirror/state';
import { Decoration, EditorView, keymap } from '@codemirror/view';
import EditorHulp, { sneltoetsenCodeMirror } from '@coderius/shared/components/EditorHulp';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import CodeMirror from '@uiw/react-codemirror';
import clsx from 'clsx';
import {
  AArrowDown,
  AArrowUp,
  ArrowDown,
  Blocks,
  Download,
  FilePlus,
  FlaskConical,
  FolderOpen,
  Play,
  RotateCcw,
  Save,
  SaveAll,
  Square,
  Unplug,
  Usb,
  Wrench,
} from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

// Lees de kleurmodus van het `data-theme`-attribuut op <html> i.p.v. via
// useColorMode uit @docusaurus/theme-common. Met pnpm krijgt theme-common
// anders een tweede fysieke kopie, wat een tweede React-context oplevert
// ("Hook ... outside the <ColorModeProvider>") en deze pagina laat crashen.
// Zelfde patroon als MonacoPane/PythonPlayground in de gedeelde packages.
function useColorMode(): { colorMode: 'light' | 'dark' } {
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark'
      : 'light',
  );
  useEffect(() => {
    const read = () =>
      setColorMode(
        document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
      );
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);
  return { colorMode };
}

import { bevestig, vraag } from '@coderius/shared/dialoog';
import { BoardFS } from '@coderius/shared/micropython/bestanden';
import { friendlyError } from '@coderius/shared/micropython/foutmeldingen';
import { SerialClient } from '@coderius/shared/micropython/serial';
import { storageKey } from '@coderius/shared/opslag';
import Palet from './Palet';
import Voorbeeld from './Voorbeeld';
import type { Bouwsteen } from './bouwstenen';
import { leesEditorHash } from './codeLink';
import { downloadCode, downloadNaam } from './download';
import { editorThema } from './kleuren';
import {
  DEFAULT_LEAPHY_BRANCH,
  DEFAULT_LEAPHY_REPO,
  LEAPHY_META_PATH,
  type LeaphyMeta,
  installLeaphyLibrary,
} from './leaphyInstaller';
import { MAX_REEKSEN, voegSample } from './plotter';
import { type PythonFout, splitsFoutSegmenten, vindLaatsteFout } from './pythonErrors';
import { type SessieStatus, type Stand, sessie } from './sessie';
import styles from './styles.module.css';

/**
 * Of er al iets over de kabel loopt. Het board kan één ding tegelijk: een
 * tweede handeling onderbreekt het programma dat draait en faalt dan zelf. De
 * knoppen staan dan uit, maar een bestand in de lijst en een sneltoets niet.
 * Kijk ook opnieuw na een dialoog: terwijl de leerling nadacht, kan er iets
 * begonnen zijn.
 */
const isBezet = () => sessie.status === 'busy';

// Eén vraag voor alle plekken waar nieuwe code over niet-opgeslagen werk heen
// komt: een bestand openen of een nieuw bestand.
function overschrijvenGoed(): Promise<boolean> {
  return bevestig('Je niet-opgeslagen wijzigingen in de editor gaan verloren.', {
    titel: 'Wijzigingen overschrijven?',
    bevestigLabel: 'Doorgaan',
    gevaarlijk: true,
  });
}

const DEBUG_DOCS_URL = '/docs/onderdelen/er-gaat-iets-mis';

/** Markeert één regel in de editor als foutregel. */
function foutRegelExtension(regel: number, klasse: string): Extension {
  return EditorView.decorations.compute(['doc'], (state) => {
    if (regel < 1 || regel > state.doc.lines) return Decoration.none;
    return Decoration.set([Decoration.line({ class: klasse }).range(state.doc.line(regel).from)]);
  });
}

function foutSignatuur(fout: PythonFout): string {
  return `${fout.type}|${fout.melding}|${fout.regel}`;
}

const PLOT_KLEUREN = ['#4fc3f7', '#ffb74d', '#81c784', '#e57373'];

/** Tekent de meetreeksen als lijnen; schaal past zich aan de data aan. */
function tekenPlot(canvas: HTMLCanvasElement, samples: number[][]): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const b = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(0, 0, b, h);
  if (samples.length < 2) {
    ctx.fillStyle = '#9a9a9a';
    ctx.font = '13px monospace';
    ctx.fillText('wachten op getallen in de uitvoer...', 10, 22);
    return;
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const s of samples) {
    for (const v of s) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const reeksen = Math.min(MAX_REEKSEN, Math.max(...samples.map((s) => s.length)));
  const x = (i: number) => 4 + (i / (samples.length - 1)) * (b - 8);
  const y = (v: number) => h - 6 - ((v - min) / (max - min)) * (h - 28);
  for (let r = 0; r < reeksen; r++) {
    ctx.strokeStyle = PLOT_KLEUREN[r];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let begonnen = false;
    samples.forEach((s, i) => {
      if (s[r] === undefined) return;
      if (begonnen) ctx.lineTo(x(i), y(s[r]));
      else {
        ctx.moveTo(x(i), y(s[r]));
        begonnen = true;
      }
    });
    ctx.stroke();
  }
  // legenda: de laatste waarde per reeks, in de reekskleur
  ctx.font = '12px monospace';
  const laatste = samples[samples.length - 1];
  let tx = 8;
  for (let r = 0; r < reeksen; r++) {
    const label = laatste[r] === undefined ? '-' : String(laatste[r]);
    ctx.fillStyle = PLOT_KLEUREN[r];
    ctx.fillText(label, tx, 15);
    tx += ctx.measureText(label).width + 16;
  }
}

const pythonTabExtensions = [
  python(),
  indentUnit.of('    '),
  EditorView.contentAttributes.of({ 'data-indent-with-tab': 'true' }),
  Prec.highest(
    keymap.of([
      {
        key: 'Tab',
        run: (view) => {
          if (completionStatus(view.state) === 'active') {
            return acceptCompletion(view);
          }
          return indentMore(view);
        },
      },
    ]),
  ),
];

const LEAPHY_REPO_STORAGE_KEY = storageKey('robotica', 'webMicroEditor.leaphyRepo');
const LEAPHY_BRANCH_STORAGE_KEY = storageKey('robotica', 'webMicroEditor.leaphyBranch');
const FONT_STORAGE_KEY = storageKey('robotica', 'webMicroEditor.fontSize');
// De sneltoetsen van deze editor (sneltoetsen hieronder en in de basicSetup).
const SNELTOETSEN = sneltoetsenCodeMirror({
  uitvoeren: 'Je code op het board draaien',
  bewaren: 'Het open bestand op het board bewaren',
});
const PALET_STORAGE_KEY = storageKey('robotica', 'webMicroEditor.bouwstenen');

// Officiële MicroPython-firmware voor de Arduino Nano RP2040 Connect.
// Nieuwe versie? Pak de laatste .uf2 van de download-pagina hieronder en werk
// deze twee regels bij.
const MICROPYTHON_UF2_URL =
  'https://micropython.org/resources/firmware/ARDUINO_NANO_RP2040_CONNECT-20260406-v1.28.0.uf2';
const MICROPYTHON_VERSION = 'v1.28.0';
const MICROPYTHON_DOWNLOAD_PAGE = 'https://micropython.org/download/ARDUINO_NANO_RP2040_CONNECT/';

type Status = SessieStatus;

/** Korte naam van het board op de statuspil (browsers geven geen vriendelijke naam). */
function labelVan(client: SerialClient | null): string | null {
  const info = client?.portInfo;
  if (info?.usbVendorId === 0x2341) return 'Arduino';
  if (info?.usbVendorId === 0x2e8a) return 'RP2040';
  return null;
}

export default function WebMicroEditor(): React.JSX.Element {
  // Opent in een nieuw tabblad, dus een kale <a>: zelf de baseUrl ervoor zetten.
  const debugDocsUrl = useBaseUrl(DEBUG_DOCS_URL);
  const supported = useMemo(() => SerialClient.isSupported(), []);
  const { colorMode } = useColorMode();
  const replRef = useRef<HTMLDivElement | null>(null);
  const vorigeTopRef = useRef<number>(0);

  // Code, geopend bestand en installer-voortgang leven in de sessie; deze
  // component toont ze alleen. Zie sessie.ts voor waarom.
  const [stand, setStand] = useState<Stand>(() => sessie.stand);
  const { code, loadedCode, currentFile, progress } = stand;
  const [status, setStatus] = useState<Status>(() => sessie.status);
  const [replText, setReplText] = useState<string>(() => sessie.replText);
  // Wie omhoog schuift om een meting terug te lezen, houdt de tekst van dat
  // moment tot hij weer onderaan is. Alleen niet meeschuiven was niet genoeg:
  // de sessie knipt vooraan weg wat boven haar maximum komt, en dan liep de
  // tekst alsnog onder de lezer door.
  const [teruggekeken, setTeruggekeken] = useState<string | null>(null);
  const shellTekst = teruggekeken ?? replText;
  const [files, setFiles] = useState<Array<{ name: string; isDir: boolean; path: string }> | null>(
    null,
  );
  const [currentDir, setCurrentDir] = useState<string>('/');
  const [showFlashHelp, setShowFlashHelp] = useState<boolean>(false);
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [leaphyRepo, setLeaphyRepo] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_LEAPHY_REPO;
    return localStorage.getItem(LEAPHY_REPO_STORAGE_KEY) ?? DEFAULT_LEAPHY_REPO;
  });
  const [leaphyBranch, setLeaphyBranch] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_LEAPHY_BRANCH;
    return localStorage.getItem(LEAPHY_BRANCH_STORAGE_KEY) ?? DEFAULT_LEAPHY_BRANCH;
  });
  const [replInput, setReplInput] = useState<string>('');
  const [replHistory, setReplHistory] = useState<string[]>([]);
  // Waar je met de pijltjes in de geschiedenis staat; -1 is de regel die je typt.
  const replHistoryIndex = useRef(-1);
  const [foutWeggedrukt, setFoutWeggedrukt] = useState<string | null>(null);
  // Kwam de laatste <stdin>-uitvoer van "Test direct" (editorcode) of van een
  // los getypte REPL-regel? Alleen in het eerste geval mag een <stdin>-fout
  // een regel in de editor markeren.
  const [stdinVanTest, setStdinVanTest] = useState<boolean>(false);
  const [portLabel, setPortLabel] = useState<string | null>(() => labelVan(sessie.client));
  const [plotterAan, setPlotterAan] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(() => {
    if (typeof window === 'undefined') return 14;
    const bewaard = Number(localStorage.getItem(FONT_STORAGE_KEY));
    return bewaard >= 12 && bewaard <= 24 ? bewaard : 14;
  });
  // Het palet met bouwstenen links van de code. Onder de 1100 pixels begint
  // het dicht: op 1024 breed bleven er naast het palet 49 tekens code over, en
  // op een telefoon staat het boven de code. Wie het open of dicht zet, houdt
  // dat.
  const [paletOpen, setPaletOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const bewaard = localStorage.getItem(PALET_STORAGE_KEY);
    if (bewaard !== null) return bewaard === 'open';
    return !window.matchMedia?.('(max-width: 1100px)').matches;
  });
  // De bouwsteen waarvan het voorbeeld is gekozen, en of het voorbeeld of de
  // shell nu te zien is: ze delen de kolom rechts van de code.
  const [voorbeeld, setVoorbeeld] = useState<Bouwsteen | null>(null);
  const [toonVoorbeeld, setToonVoorbeeld] = useState<boolean>(false);
  // De uitvoer die de leerling al zag; komt er meer bij terwijl het voorbeeld
  // open staat, dan krijgt het tabblad Shell een stip.
  const [gezieneUitvoer, setGezieneUitvoer] = useState<string>(() => sessie.replText);
  const samplesRef = useRef<number[][]>([]);
  const lineBufRef = useRef<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Verhoogd bij elk nieuw sample; de tekenloop slaat identieke frames over.
  const plotVersieRef = useRef<number>(0);
  const isDirty = code !== loadedCode;
  const paletZichtbaar = paletOpen && files === null;

  // De laatste Python-fout uit de REPL-stroom, voor de banner en de
  // regelmarkering. Wissen van de REPL (bij elke Run) reset dit vanzelf.
  const fout = useMemo(() => vindLaatsteFout(replText), [replText]);
  const foutZichtbaar = fout !== null && foutSignatuur(fout) !== foutWeggedrukt;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LEAPHY_REPO_STORAGE_KEY, leaphyRepo);
    }
  }, [leaphyRepo]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LEAPHY_BRANCH_STORAGE_KEY, leaphyBranch);
    }
  }, [leaphyBranch]);

  // In een layout-effect: bij een gewoon effect kan de browser tussen de
  // nieuwe tekst en het schuiven een scroll melden, en dan leek het alsof de
  // leerling zelf omhoog was gegaan.
  // biome-ignore lint/correctness/useExhaustiveDependencies: shellTekst en toonVoorbeeld zijn de aanleiding (nieuwe uitvoer, de shell weer in beeld).
  useLayoutEffect(() => {
    const el = replRef.current;
    if (!el || teruggekeken !== null) return;
    el.scrollTop = el.scrollHeight;
    vorigeTopRef.current = el.scrollTop;
  }, [shellTekst, teruggekeken, toonVoorbeeld]);

  const appendRepl = useCallback((text: string) => {
    // Voed de plotter met complete regels; de rest wacht op de volgende chunk.
    lineBufRef.current += text;
    const delen = lineBufRef.current.split('\n');
    lineBufRef.current = delen.pop() ?? '';
    // Niet trimmen: de inspringing van traceback-regels is juist het signaal
    // waarmee de plotter ze herkent en overslaat.
    for (const regel of delen) {
      if (voegSample(samplesRef.current, regel)) plotVersieRef.current += 1;
    }

    // De sessie houdt de tekst (en het plafond) bij; hier alleen weergeven.
    setReplText(sessie.replText);
  }, []);

  // Alles wat de editor zelf in de shell zet gaat via de sessie: die geeft het
  // door aan de component die er nú is, of spaart het op tot de volgende.
  const schrijf = useCallback((text: string) => sessie.schrijf(text), []);

  const clearRepl = useCallback(() => {
    samplesRef.current = [];
    lineBufRef.current = '';
    plotVersieRef.current += 1;
    setFoutWeggedrukt(null);
    setTeruggekeken(null);
    sessie.wis();
    setReplText('');
  }, []);

  // Code die via "Open in de editor" onder een lesvoorbeeld meekomt (#code=…).
  // biome-ignore lint/correctness/useExhaustiveDependencies: bewust alleen bij mount; `code` is daar nog de beginstand.
  useEffect(() => {
    const geladen = leesEditorHash(window.location.hash);
    if (geladen === null) return;
    // Pas ná de keuze de hash strippen: wie annuleert (bv. om eerst eigen
    // code te kopiëren) houdt zo een URL die de lescode opnieuw aanbiedt.
    const laad = async () => {
      if (code.trim() !== '' && code !== geladen) {
        const zeker = await bevestig('De code uit de les vervangt je huidige code in de editor.', {
          titel: 'Code uit de les laden?',
          bevestigLabel: 'Vervangen',
          gevaarlijk: true,
        });
        if (!zeker) return;
      }
      window.history.replaceState(null, '', window.location.pathname);
      sessie.zet({ code: geladen, loadedCode: geladen, currentFile: null });
    };
    void laad();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(FONT_STORAGE_KEY, String(fontSize));
    }
  }, [fontSize]);

  // De plotter tekent op een eigen ritme vanuit de sample-ref, zodat een
  // print-loop van 100 Hz geen 100 React-renders per seconde veroorzaakt.
  // Zonder nieuwe samples wordt er ook niet hertekend (batterij/beamer).
  useEffect(() => {
    if (!plotterAan) return;
    let raf = 0;
    let getekend = -1;
    const teken = () => {
      if (canvasRef.current && plotVersieRef.current !== getekend) {
        tekenPlot(canvasRef.current, samplesRef.current);
        getekend = plotVersieRef.current;
      }
      raf = requestAnimationFrame(teken);
    };
    raf = requestAnimationFrame(teken);
    return () => cancelAnimationFrame(raf);
  }, [plotterAan]);

  // Bezig/klaar loopt via de sessie, zodat het einde van een operatie die vóór
  // een paginawissel begon bij de huidige component aankomt en niet bij de
  // oude. Valt de verbinding intussen weg, dan meldt de sessie 'disconnected'.
  const setBusy = useCallback(() => sessie.beginOperatie(), []);
  const setIdle = useCallback((operatie: number) => sessie.eindOperatie(operatie), []);

  // De verbinding zelf leeft in `sessie`, buiten React: zo overleeft hij een
  // paginawissel. Deze component meldt zich alleen aan als luisteraar, en
  // probeert na een herlaad stil opnieuw te verbinden met de bekende poort.
  useEffect(() => {
    const afmelden = sessie.luister({
      onData: appendRepl,
      onStatus: (nieuw) => {
        setStatus(nieuw);
        setPortLabel(labelVan(sessie.client));
        // De lijst is van het board dat er net nog was.
        if (nieuw === 'disconnected') setFiles(null);
      },
      onStand: setStand,
    });
    setStatus(sessie.status);
    setPortLabel(labelVan(sessie.client));
    setStand(sessie.stand);
    setReplText(sessie.replText);
    if (!sessie.client) void sessie.herverbind();
    return afmelden;
  }, [appendRepl]);

  const connect = useCallback(async () => {
    if (!supported) return;
    await sessie.verbind();
  }, [supported]);

  const disconnect = useCallback(async () => {
    if (!sessie.client) return;
    await sessie.verbreek();
  }, []);

  const runOnBoard = useCallback(async () => {
    const c = sessie.client;
    if (!c || isBezet()) return;
    if (currentFile && currentFile !== '/main.py') {
      const zeker = await bevestig(
        `Run schrijft je code naar /main.py, niet naar het geopende ${currentFile}.`,
        { titel: 'Naar main.py schrijven?', bevestigLabel: 'Run' },
      );
      if (!zeker || isBezet()) return;
    }
    const operatie = setBusy();
    clearRepl();
    schrijf('[uploaden naar main.py...]\n');
    try {
      const fs = new BoardFS(c);
      await fs.writeFile('/main.py', code);
      sessie.zet({ currentFile: '/main.py', loadedCode: code });
      schrijf('[main.py opgeslagen, soft reboot]\n');
      await c.softReboot();
      setIdle(operatie);
    } catch (err) {
      schrijf(`\n[fout: ${friendlyError(err)}]\n`);
      setIdle(operatie);
    }
  }, [code, currentFile, schrijf, clearRepl, setBusy, setIdle]);

  const saveCurrent = useCallback(async () => {
    const c = sessie.client;
    if (!c || !currentFile || isBezet()) return;
    const operatie = setBusy();
    try {
      const fs = new BoardFS(c);
      await fs.writeFile(currentFile, code);
      sessie.zet({ loadedCode: code });
      schrijf(`[opgeslagen: ${currentFile}]\n`);
      setIdle(operatie);
    } catch (err) {
      schrijf(`\n[opslaan mislukt: ${friendlyError(err)}]\n`);
      setIdle(operatie);
    }
  }, [code, currentFile, schrijf, setBusy, setIdle]);

  /** Draait de editor-code eenmalig via de raw REPL, zonder main.py aan te raken. */
  const testDirect = useCallback(async () => {
    const c = sessie.client;
    if (!c || isBezet()) return;
    const operatie = setBusy();
    clearRepl();
    setStdinVanTest(true);
    schrijf('[test zonder opslaan — Stop onderbreekt]\n');
    try {
      await c.runCode(code, 0, schrijf);
    } catch (err) {
      schrijf(`\n[test mislukt: ${friendlyError(err)}]\n`);
    }
    setIdle(operatie);
  }, [code, schrijf, clearRepl, setBusy, setIdle]);

  const openFile = useCallback(
    async (path: string) => {
      const c = sessie.client;
      if (!c || isBezet()) return;
      if (isDirty && (!(await overschrijvenGoed()) || isBezet())) return;
      const operatie = setBusy();
      try {
        const fs = new BoardFS(c);
        const bytes = await fs.readFile(path);
        const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        sessie.zet({ code: text, loadedCode: text, currentFile: path });
        schrijf(`[geopend: ${path}]\n`);
        setIdle(operatie);
      } catch (err) {
        schrijf(`\n[openen mislukt: ${friendlyError(err)}]\n`);
        setIdle(operatie);
      }
    },
    [isDirty, schrijf, setBusy, setIdle],
  );

  const newFile = useCallback(async () => {
    if (isDirty && !(await overschrijvenGoed())) return;
    sessie.zet({ code: '', loadedCode: '', currentFile: null });
  }, [isDirty]);

  const stop = useCallback(async () => {
    const c = sessie.client;
    if (!c) return;
    try {
      await c.interrupt();
      schrijf('\n[KeyboardInterrupt verstuurd]\n');
    } catch (err) {
      schrijf(`\n[stop mislukt: ${friendlyError(err)}]\n`);
    }
  }, [schrijf]);

  const herstart = useCallback(async () => {
    const c = sessie.client;
    if (!c || isBezet()) return;
    clearRepl();
    schrijf('[herstart: main.py draait opnieuw]\n');
    try {
      // Eerst onderbreken: Ctrl-D werkt alleen vanuit de REPL-prompt. Tijdens
      // een draaiende while True-loop zou hij anders genegeerd worden
      // (mpremote doet dit om dezelfde reden).
      await c.interrupt();
      await new Promise((r) => setTimeout(r, 100));
      await c.softReboot();
    } catch (err) {
      schrijf(`\n[herstart mislukt: ${friendlyError(err)}]\n`);
    }
  }, [schrijf, clearRepl]);

  // Ctrl+S hoort niet de browser-opslaan-dialoog te openen. Is er een los
  // bestand open, dan slaat hij dat op; anders volstaat de melding dat de
  // browser al automatisch bewaart (Run schrijft naar het board).
  const saveShortcut = useCallback(() => {
    if (currentFile && currentFile !== '/main.py' && sessie.client) {
      saveCurrent();
    } else {
      schrijf('[je code staat automatisch bewaard in de browser]\n');
    }
  }, [currentFile, saveCurrent, schrijf]);

  // Sneltoetsen via een ref, zodat de CodeMirror-extensies stabiel blijven
  // terwijl de callbacks per toetsaanslag veranderen (ze hangen aan `code`).
  const actiesRef = useRef<{ run: () => void; save: () => void }>({
    run: () => {},
    save: () => {},
  });
  useEffect(() => {
    actiesRef.current = { run: runOnBoard, save: saveShortcut };
  });

  const sneltoetsen = useMemo(
    () =>
      Prec.highest(
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              actiesRef.current.run();
              return true;
            },
          },
          {
            key: 'Mod-s',
            run: () => {
              actiesRef.current.save();
              return true;
            },
          },
        ]),
      ),
    [],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey)) return;
      const toets = e.key.toLowerCase();
      if (toets !== 's' && toets !== 'enter') return;
      e.preventDefault();
      // Staat er een vraag open, dan gaat die voor: nog een keer Ctrl+Enter
      // zette er dezelfde vraag bovenop.
      if (document.querySelector('dialog[open]')) return;
      if (toets === 's') actiesRef.current.save();
      else actiesRef.current.run();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // <stdin>-tracebacks passen alleen op de editorbuffer als ze uit "Test
  // direct" komen (een los getypte REPL-regel heeft ook <stdin>); main.py-
  // fouten alleen markeren als main.py ook echt openstaat.
  const foutRegelInEditor =
    (fout?.bron === '<stdin>' && stdinVanTest) ||
    (fout?.bron === 'main.py' && currentFile === '/main.py');

  const editorExtensions = useMemo(() => {
    const ext: Extension[] = [...pythonTabExtensions, sneltoetsen];
    if (foutZichtbaar && fout?.regel && foutRegelInEditor) {
      ext.push(foutRegelExtension(fout.regel, styles.foutRegel));
    }
    return ext;
  }, [sneltoetsen, fout, foutZichtbaar, foutRegelInEditor]);

  const installLib = useCallback(async () => {
    const c = sessie.client;
    if (!c) return;
    const operatie = setBusy();
    sessie.zet({ progress: { done: 0, total: 0, current: 'lijst ophalen...' } });
    try {
      const fs = new BoardFS(c);
      await installLeaphyLibrary(fs, (p) => sessie.zet({ progress: p }), {
        repo: leaphyRepo,
        branch: leaphyBranch,
      });
      sessie.zet({ progress: null });
      const isDefault =
        leaphyRepo === DEFAULT_LEAPHY_REPO && leaphyBranch === DEFAULT_LEAPHY_BRANCH;
      schrijf(
        isDefault
          ? '\n[Leaphy-library geïnstalleerd]\n'
          : `\n[Leaphy-library geïnstalleerd vanaf ${leaphyRepo}@${leaphyBranch}]\n`,
      );
      setIdle(operatie);
    } catch (err) {
      sessie.zet({ progress: null });
      schrijf(`\n[installer mislukt: ${friendlyError(err)}]\n`);
      setIdle(operatie);
    }
  }, [schrijf, setBusy, setIdle, leaphyRepo, leaphyBranch]);

  const sendReplLine = useCallback(() => {
    const c = sessie.client;
    if (!c || status !== 'connected') return;
    const line = replInput;
    setStdinVanTest(false);
    c.typeLine(line).catch((err) => {
      schrijf(`\n[typen mislukt: ${friendlyError(err)}]\n`);
    });
    setReplHistory((prev) => [...prev, line]);
    replHistoryIndex.current = -1;
    setReplInput('');
  }, [status, replInput, schrijf]);

  const handleReplKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendReplLine();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (replHistory.length === 0) return;
        const idx = replHistoryIndex.current;
        const next = idx === -1 ? replHistory.length - 1 : Math.max(0, idx - 1);
        replHistoryIndex.current = next;
        setReplInput(replHistory[next]);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (replHistoryIndex.current === -1) return;
        const next = replHistoryIndex.current + 1;
        const voorbij = next >= replHistory.length;
        replHistoryIndex.current = voorbij ? -1 : next;
        setReplInput(voorbij ? '' : replHistory[next]);
      }
    },
    [sendReplLine, replHistory],
  );

  // Ook aan het eind van Opslaan als en Verwijderen, die zelf nog bezig zijn;
  // een klik in de lijst gaat via `openMap`.
  const refreshFiles = useCallback(
    async (dir = currentDir) => {
      const c = sessie.client;
      if (!c) return;
      const operatie = setBusy();
      try {
        const fs = new BoardFS(c);
        const items = await fs.listdir(dir);
        const withPaths = items.map((it) => ({
          ...it,
          path: dir.endsWith('/') ? dir + it.name : `${dir}/${it.name}`,
        }));
        // Toon alleen .py-bestanden en de lib-map. In de root verbergen we andere
        // mappen; binnen lib blijven submappen zichtbaar zodat je kunt bladeren.
        const visible = withPaths.filter((it) =>
          it.isDir ? (dir === '/' ? it.name === 'lib' : true) : it.name.endsWith('.py'),
        );
        setFiles(visible);
        setCurrentDir(dir);
        setIdle(operatie);
      } catch (err) {
        schrijf(`\n[bestandslijst mislukt: ${friendlyError(err)}]\n`);
        setIdle(operatie);
      }
    },
    [currentDir, schrijf, setBusy, setIdle],
  );

  const openMap = useCallback(
    async (dir: string) => {
      if (!isBezet()) await refreshFiles(dir);
    },
    [refreshFiles],
  );

  const deleteFile = useCallback(
    async (path: string) => {
      const c = sessie.client;
      if (!c || isBezet()) return;
      const zeker = await bevestig(`${path} verdwijnt van het board.`, {
        titel: 'Bestand verwijderen?',
        bevestigLabel: 'Verwijderen',
        gevaarlijk: true,
      });
      if (!zeker || isBezet()) return;
      const operatie = setBusy();
      try {
        const fs = new BoardFS(c);
        await fs.remove(path);
        schrijf(`[verwijderd: ${path}]\n`);
        if (currentFile === path || currentFile?.startsWith(`${path}/`)) {
          // De code staat nu alleen nog in de editor: niet meer opgeslagen,
          // zodat Nieuw het eerst vraagt.
          sessie.zet({ currentFile: null, loadedCode: '' });
        }
        await refreshFiles();
      } catch (err) {
        schrijf(`\n[verwijderen mislukt: ${friendlyError(err)}]\n`);
        setIdle(operatie);
      }
    },
    [schrijf, refreshFiles, setBusy, setIdle, currentFile],
  );

  const saveAs = useCallback(async () => {
    const c = sessie.client;
    if (!c || isBezet()) return;
    const invoer = await vraag('Bestandsnaam op het board:', {
      titel: 'Opslaan als',
      standaard: currentFile ?? '/mijn_script.py',
      bevestigLabel: 'Opslaan',
      valideer: (w) => (w ? null : 'Geef het bestand een naam.'),
    });
    if (!invoer || isBezet()) return;
    let pad = invoer;
    if (!pad.startsWith('/')) pad = `/${pad}`;
    if (!pad.includes('.')) pad = `${pad}.py`;
    const operatie = setBusy();
    try {
      const fs = new BoardFS(c);
      await fs.writeFile(pad, code);
      sessie.zet({ currentFile: pad, loadedCode: code });
      schrijf(`[opgeslagen: ${pad}]\n`);
      if (files !== null) await refreshFiles();
      setIdle(operatie);
    } catch (err) {
      schrijf(`\n[opslaan mislukt: ${friendlyError(err)}]\n`);
      setIdle(operatie);
    }
  }, [code, currentFile, files, refreshFiles, schrijf, setBusy, setIdle]);

  /** Toont welke Leaphy-library op het board staat (herkomst-stempel van de installer). */
  const checkLibrary = useCallback(async () => {
    const c = sessie.client;
    if (!c) return;
    const operatie = setBusy();
    const fs = new BoardFS(c);
    try {
      const meta: LeaphyMeta = JSON.parse(
        new TextDecoder().decode(await fs.readFile(LEAPHY_META_PATH)),
      );
      schrijf(
        `[library op board: ${meta.repo}@${meta.branch}, geïnstalleerd op ${meta.installedAt.slice(0, 10)}]\n`,
      );
    } catch {
      // Geen stempel: kijk of de library er überhaupt staat. Faalt ook dat,
      // dan is het een verbindingsprobleem — niet "geen library" melden.
      try {
        const lib = await fs.listdir('/lib');
        schrijf(
          lib.some((i) => i.name === 'leaphymicropython')
            ? '[library aanwezig; herkomst onbekend (niet via deze editor geïnstalleerd)]\n'
            : '[geen leaphymicropython-library op het board gevonden]\n',
        );
      } catch (err) {
        schrijf(`\n[check mislukt: ${friendlyError(err)}]\n`);
      }
    }
    setIdle(operatie);
  }, [schrijf, setBusy, setIdle]);

  // Een klik op een bouwsteen toont zijn voorbeeld; nog een klik sluit het.
  const kiesBouwsteen = useCallback(
    (bouwsteen: Bouwsteen) => {
      const sluit = toonVoorbeeld && voorbeeld?.id === bouwsteen.id;
      setVoorbeeld(sluit ? null : bouwsteen);
      setToonVoorbeeld(!sluit);
    },
    [toonVoorbeeld, voorbeeld],
  );

  // Wie zijn code draait, wil de uitvoer zien: terug naar de shell.
  useEffect(() => {
    if (status === 'busy') setToonVoorbeeld(false);
  }, [status]);

  useEffect(() => {
    if (!toonVoorbeeld) setGezieneUitvoer(replText);
  }, [toonVoorbeeld, replText]);

  // Bouwstenen en Bestanden op board delen de kolom links van de code: wie
  // de ene opent, sluit de andere.
  const wisselPalet = useCallback(() => {
    const open = files !== null ? true : !paletOpen;
    setFiles(null);
    setPaletOpen(open);
    localStorage.setItem(PALET_STORAGE_KEY, open ? 'open' : 'dicht');
  }, [files, paletOpen]);

  const downloadFirmware = useCallback(() => {
    // micropython.org levert het bestand als octet-stream, dus de browser
    // downloadt het direct — geen fetch/CORS nodig.
    const a = document.createElement('a');
    a.href = MICROPYTHON_UF2_URL;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShowFlashHelp(true);
  }, []);

  if (!supported) {
    return (
      <div className={styles.root}>
        <div className={styles.warning}>
          <strong>Deze browser ondersteunt WebSerial niet.</strong>
          <p>
            Gebruik Google Chrome of Microsoft Edge (versie 89+) om met het board te kunnen praten
            vanuit de browser. Werkt dat niet? Volg dan de Thonny-instructies onder{' '}
            <Link to="/docs/onderdelen/installatie#editor">Installatie</Link>.
          </p>
        </div>
      </div>
    );
  }

  const connected = status === 'connected' || status === 'busy';

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <span
          className={clsx(
            styles.status,
            status === 'disconnected' && styles.statusDisconnected,
            status === 'connected' && styles.statusConnected,
            (status === 'busy' || status === 'verbindt') && styles.statusBusy,
          )}
        >
          <span className={styles.statusDot} />
          {status === 'disconnected' && 'Niet verbonden'}
          {status === 'verbindt' && 'Opnieuw verbinden...'}
          {status === 'connected' && `Verbonden${portLabel ? ` — ${portLabel}` : ''}`}
          {status === 'busy' && 'Bezig...'}
        </span>

        {/* De volgende stap is gevuld, de rest rustig: niet verbonden is dat
            Verbind, daarna Run. Een uitgeschakelde knop is een lege omtrek,
            geen groot gekleurd blok dat klikbaar lijkt. */}
        {!connected && (
          <button
            type="button"
            className={clsx(styles.btn, styles.btnPrimary)}
            onClick={connect}
            disabled={status === 'verbindt'}
          >
            <Usb aria-hidden="true" size={16} />
            Verbind met board
          </button>
        )}
        {connected && (
          <button
            type="button"
            className={styles.btn}
            onClick={disconnect}
            disabled={status === 'busy'}
          >
            <Unplug aria-hidden="true" size={16} />
            Verbreek
          </button>
        )}

        <button
          type="button"
          className={clsx(styles.btn, styles.btnRun, connected && styles.btnPrimary)}
          onClick={runOnBoard}
          disabled={!connected || status === 'busy'}
          title="Schrijft de code naar /main.py en herstart het board (Ctrl+Enter)"
        >
          <Play aria-hidden="true" size={17} fill="currentColor" strokeWidth={1.5} />
          Run op board
          <kbd className={styles.sneltoets}>Ctrl ↵</kbd>
        </button>
        <button
          type="button"
          className={clsx(styles.btn, styles.btnStop)}
          onClick={stop}
          disabled={!connected}
          title="Onderbreek het draaiende programma (KeyboardInterrupt)"
        >
          <Square aria-hidden="true" size={13} fill="currentColor" strokeWidth={1.5} />
          Stop
        </button>
        <button
          type="button"
          className={styles.btn}
          onClick={testDirect}
          disabled={!connected || status === 'busy'}
          title="Draait de code eenmalig, zonder main.py te veranderen"
        >
          <FlaskConical aria-hidden="true" size={16} />
          Test direct
        </button>

        <span className={styles.spacer} />

        <button
          type="button"
          className={clsx(styles.btn, setupOpen && styles.btnActief)}
          onClick={() => setSetupOpen((v) => !v)}
          aria-expanded={setupOpen}
          title="Eenmalig per board: MicroPython en de Leaphy-library erop zetten"
        >
          <Wrench aria-hidden="true" size={16} />
          Board instellen
        </button>
      </div>

      <div className={styles.toolbarSecundair}>
        <fieldset className={styles.knopGroep} aria-label="Bestand">
          <button
            type="button"
            className={styles.btn}
            onClick={() => void newFile()}
            title="Leeg de editor (begin een nieuw bestand)"
          >
            <FilePlus aria-hidden="true" size={15} />
            Nieuw
          </button>
          {currentFile && currentFile !== '/main.py' && (
            <button
              type="button"
              className={styles.btn}
              onClick={saveCurrent}
              disabled={!connected || status === 'busy' || !isDirty}
              title={`Schrijft de code naar ${currentFile} (geen reboot)`}
            >
              <Save aria-hidden="true" size={15} />
              Opslaan
            </button>
          )}
          <button
            type="button"
            className={styles.btn}
            onClick={saveAs}
            disabled={!connected || status === 'busy'}
            title="Sla de code onder een zelfgekozen naam op het board op"
          >
            <SaveAll aria-hidden="true" size={15} />
            Opslaan als...
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => downloadCode(code, downloadNaam(currentFile))}
            title={`Bewaar de code als ${downloadNaam(currentFile)} op je computer, bijvoorbeeld om in te leveren bij Robot checken`}
          >
            <Download aria-hidden="true" size={15} />
            Download
          </button>
        </fieldset>
        <fieldset className={styles.knopGroep} aria-label="Board">
          <button
            type="button"
            className={styles.btn}
            onClick={herstart}
            disabled={!connected || status === 'busy'}
            title="Herstart het board; main.py draait dan opnieuw"
          >
            <RotateCcw aria-hidden="true" size={15} />
            Herstart
          </button>
          <button
            type="button"
            className={clsx(styles.btn, files !== null && styles.btnActief)}
            onClick={() => (files === null ? openMap('/') : setFiles(null))}
            disabled={!connected || status === 'busy'}
            aria-pressed={files !== null}
          >
            <FolderOpen aria-hidden="true" size={15} />
            {files === null ? 'Bestanden op board' : 'Verberg bestanden'}
          </button>
        </fieldset>
        <button
          type="button"
          className={clsx(styles.btn, paletZichtbaar && styles.btnActief)}
          onClick={wisselPalet}
          aria-pressed={paletZichtbaar}
          title="Onderdelen en Python-stappen, elk met een voorbeeld en links naar de uitleg"
        >
          <Blocks aria-hidden="true" size={15} />
          Bouwstenen
        </button>

        <span className={styles.spacer} />

        <fieldset className={styles.knopGroep} aria-label="Lettergrootte en sneltoetsen">
          <button
            type="button"
            className={styles.btn}
            onClick={() => setFontSize((v) => Math.max(12, v - 2))}
            disabled={fontSize <= 12}
            aria-label="Kleinere letters"
            title="Kleinere letters"
          >
            <AArrowDown aria-hidden="true" size={17} />
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => setFontSize((v) => Math.min(24, v + 2))}
            disabled={fontSize >= 24}
            aria-label="Grotere letters"
            title="Grotere letters (handig op de beamer)"
          >
            <AArrowUp aria-hidden="true" size={17} />
          </button>
          <EditorHulp sneltoetsen={SNELTOETSEN} letters={false} className={styles.btn} />
        </fieldset>
      </div>

      {!connected && !setupOpen && (
        <p className={styles.hint}>
          Sluit het board met een USB-kabel aan, klik op <strong>Verbind met board</strong> en kies
          je board in de lijst. Daarna zet <strong>Run op board</strong> je code op het board.
          Splinternieuw board, of werkt <code>import leaphymicropython</code> niet? Klik dan op{' '}
          <strong>Board instellen</strong>.
        </p>
      )}

      {setupOpen && (
        <div className={styles.setupPaneel}>
          <div className={styles.setupHead}>
            <strong>Board instellen (eenmalig per board)</strong>
            <button
              type="button"
              className={styles.fileDelete}
              onClick={() => setSetupOpen(false)}
              title="Sluiten"
            >
              ✕
            </button>
          </div>
          <p>
            Twee stappen die je per board maar één keer doet: MicroPython op het board zetten, en
            daarna de Leaphy-library installeren. Stap 2 kan pas als het board verbonden is.
          </p>
          <div className={styles.setupActies}>
            <button
              type="button"
              className={styles.btn}
              onClick={downloadFirmware}
              title={`Download de MicroPython-firmware (${MICROPYTHON_VERSION}) om op het board te flashen`}
            >
              1. MicroPython-firmware ({MICROPYTHON_VERSION})
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={installLib}
              disabled={!connected || status === 'busy'}
              title={connected ? undefined : 'Verbind eerst met het board'}
            >
              2. Installeer Leaphy-library
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={checkLibrary}
              disabled={!connected || status === 'busy'}
              title={
                connected
                  ? 'Kijk welke library-versie er op het board staat'
                  : 'Verbind eerst met het board'
              }
            >
              Check library op board
            </button>
          </div>

          {showFlashHelp && (
            <div className={styles.flashHelp}>
              <div className={styles.flashHelpHead}>
                <strong>MicroPython flashen ({MICROPYTHON_VERSION})</strong>
                <button
                  type="button"
                  className={styles.fileDelete}
                  onClick={() => setShowFlashHelp(false)}
                  title="Sluiten"
                >
                  ✕
                </button>
              </div>
              <ol>
                <li>
                  De download van het <code>.uf2</code>-bestand start automatisch. Komt hij niet?{' '}
                  <a href={MICROPYTHON_UF2_URL}>Download hem dan hier</a>.
                </li>
                <li>
                  Druk <strong>twee keer snel achter elkaar</strong> op de reset-knop van het board.
                  Er verschijnt nu een nieuwe schijf met de naam <code>RPI-RP2</code>.
                </li>
                <li>
                  Sleep het gedownloade <code>.uf2</code>-bestand op die <code>RPI-RP2</code>
                  -schijf.
                </li>
                <li>
                  Het board herstart vanzelf met MicroPython. Klik daarna op{' '}
                  <strong>Verbind met board</strong>.
                </li>
              </ol>
              <p className={styles.flashHelpFoot}>
                Andere versie nodig? Kies hem op de{' '}
                <a href={MICROPYTHON_DOWNLOAD_PAGE}>officiële MicroPython-pagina</a>.
              </p>
            </div>
          )}

          <details className={styles.leaphyAdvanced}>
            <summary>Geavanceerd: andere Leaphy-bron</summary>
            <div className={styles.leaphyAdvancedFields}>
              <label className={styles.leaphyAdvancedField}>
                Repo
                <input
                  type="text"
                  value={leaphyRepo}
                  onChange={(e) => setLeaphyRepo(e.target.value)}
                  placeholder={DEFAULT_LEAPHY_REPO}
                />
              </label>
              <label className={styles.leaphyAdvancedField}>
                Branch
                <input
                  type="text"
                  value={leaphyBranch}
                  onChange={(e) => setLeaphyBranch(e.target.value)}
                  placeholder={DEFAULT_LEAPHY_BRANCH}
                />
              </label>
              {(leaphyRepo !== DEFAULT_LEAPHY_REPO || leaphyBranch !== DEFAULT_LEAPHY_BRANCH) && (
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => {
                    setLeaphyRepo(DEFAULT_LEAPHY_REPO);
                    setLeaphyBranch(DEFAULT_LEAPHY_BRANCH);
                  }}
                >
                  Terug naar standaard
                </button>
              )}
            </div>
          </details>
        </div>
      )}

      {progress && (
        <div className={styles.progress}>
          <span>
            Bezig met installeren: {progress.current}
            {progress.total > 0 && ` (${progress.done}/${progress.total})`}
          </span>
          {progress.total > 0 && (
            <progress className={styles.progressBalk} value={progress.done} max={progress.total} />
          )}
        </div>
      )}

      {foutZichtbaar && fout && (
        <div className={styles.foutBanner}>
          <div className={styles.foutBannerHead}>
            <strong>
              {fout.type}
              {fout.regel !== null && foutRegelInEditor && ` op regel ${fout.regel}`}
            </strong>
            <button
              type="button"
              className={styles.fileDelete}
              onClick={() => setFoutWeggedrukt(foutSignatuur(fout))}
              title="Sluiten"
            >
              ✕
            </button>
          </div>
          {fout.melding && <code className={styles.foutBannerMelding}>{fout.melding}</code>}
          <p className={styles.foutBannerUitleg}>
            {fout.uitleg} Kom je er niet uit? Kijk op de pagina{' '}
            <a href={debugDocsUrl} target="_blank" rel="noreferrer">
              Er gaat iets mis
            </a>
            .
          </p>
        </div>
      )}

      <div className={styles.workArea}>
        {files !== null && (
          <div className={styles.workPaneNarrow}>
            <div className={styles.fileLabel}>
              <span>Bestanden op board</span>
            </div>
            <div className={styles.fileList}>
              <div className={styles.fileDirHeader}>
                {currentDir}
                {currentDir !== '/' && (
                  <button
                    type="button"
                    className={clsx(styles.fileDelete, styles.fileUp)}
                    onClick={() => {
                      const parent = currentDir.replace(/\/[^/]+\/?$/, '') || '/';
                      void openMap(parent);
                    }}
                    title="Naar de bovenliggende map"
                  >
                    ↑ omhoog
                  </button>
                )}
              </div>
              {files.length === 0 && <div>(leeg)</div>}
              {files.map((f) => (
                <div className={styles.fileRow} key={f.name}>
                  <span className={styles.fileKind}>{f.isDir ? 'map' : 'bestand'}</span>
                  <button
                    type="button"
                    className={styles.fileName}
                    onClick={() => (f.isDir ? openMap(f.path) : openFile(f.path))}
                    title={f.isDir ? 'Open map' : 'Open in editor'}
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    className={styles.fileDelete}
                    onClick={() => deleteFile(f.path)}
                    title={`Verwijder ${f.name} van het board`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {paletZichtbaar && (
          <div className={clsx(styles.workPaneNarrow, styles.workPanePalet)}>
            <div className={styles.fileLabel}>
              <span>Kies een voorbeeld</span>
            </div>
            <Palet
              onKies={kiesBouwsteen}
              gekozen={toonVoorbeeld ? (voorbeeld?.id ?? null) : null}
            />
          </div>
        )}

        <div className={styles.workPaneWide}>
          <div className={styles.fileLabel}>
            <span>
              Bewerkt: <code>{currentFile ?? 'Nieuw bestand'}</code>
              {isDirty && (
                <span className={styles.dirtyMark} title="niet-opgeslagen wijzigingen">
                  {' '}
                  •
                </span>
              )}
            </span>
          </div>

          <div className={styles.editorWrap} style={{ fontSize }}>
            <CodeMirror
              className={styles.editorVak}
              value={code}
              onChange={(nieuw) => sessie.zet({ code: nieuw })}
              extensions={editorExtensions}
              theme={editorThema(colorMode === 'dark')}
              height="100%"
              basicSetup={{
                lineNumbers: true,
                highlightActiveLine: true,
                foldGutter: true,
                autocompletion: true,
                indentOnInput: true,
              }}
            />
          </div>
        </div>

        {/* De shell en het voorbeeld van een bouwsteen delen deze kolom. Het
            voorbeeld staat zo naast de code terwijl de leerling typt; de shell
            blijft gemount, want uitvoer komt ook binnen als hij dicht is. */}
        <div className={clsx(styles.workPane, toonVoorbeeld && styles.workPaneVoorbeeld)}>
          <div className={styles.replWrap}>
            <div className={styles.replHeader}>
              {voorbeeld ? (
                <fieldset className={styles.knopGroep} aria-label="Shell of voorbeeld">
                  <button
                    type="button"
                    className={clsx(
                      styles.btn,
                      styles.btnKlein,
                      !toonVoorbeeld && styles.btnActief,
                    )}
                    aria-pressed={!toonVoorbeeld}
                    onClick={() => setToonVoorbeeld(false)}
                  >
                    Shell
                    {toonVoorbeeld && replText !== gezieneUitvoer && (
                      <span className={styles.dirtyMark} title="nieuwe uitvoer">
                        {' '}
                        •
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={clsx(styles.btn, styles.btnKlein, toonVoorbeeld && styles.btnActief)}
                    aria-pressed={toonVoorbeeld}
                    onClick={() => setToonVoorbeeld(true)}
                  >
                    Voorbeeld
                  </button>
                </fieldset>
              ) : (
                <span className={styles.replLabel} title="ook wel REPL-output genoemd">
                  Shell
                </span>
              )}
              {!toonVoorbeeld && (
                <>
                  <button
                    type="button"
                    className={clsx(styles.btn, styles.btnKlein)}
                    onClick={clearRepl}
                  >
                    Wis
                  </button>
                  <button
                    type="button"
                    className={clsx(styles.btn, styles.btnKlein, plotterAan && styles.btnActief)}
                    onClick={() => setPlotterAan((v) => !v)}
                    title="Tekent getallen uit de uitvoer als grafiek — handig bij het kalibreren van je sensoren"
                  >
                    Plotter
                  </button>
                </>
              )}
            </div>
            {toonVoorbeeld && voorbeeld && (
              <Voorbeeld
                bouwsteen={voorbeeld}
                donker={colorMode === 'dark'}
                onSluit={() => {
                  setVoorbeeld(null);
                  setToonVoorbeeld(false);
                }}
              />
            )}
            <div className={styles.shellDeel} hidden={toonVoorbeeld}>
              {plotterAan && (
                <canvas ref={canvasRef} className={styles.plot} width={600} height={160} />
              )}
              <div
                className={styles.repl}
                data-shell
                ref={replRef}
                style={{ fontSize }}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  // Dicht (het voorbeeld staat open) heeft hij geen maten.
                  if (el.clientHeight === 0) return;
                  const onder = el.scrollHeight - el.scrollTop - el.clientHeight;
                  if (onder < 8) setTeruggekeken(null);
                  else if (el.scrollTop < vorigeTopRef.current) setTeruggekeken(shellTekst);
                  vorigeTopRef.current = el.scrollTop;
                }}
              >
                {shellTekst
                  ? (() => {
                      let positie = 0;
                      return splitsFoutSegmenten(shellTekst).map((segment) => {
                        const key = positie;
                        positie += segment.tekst.length;
                        return segment.fout ? (
                          <span key={key} className={styles.replFout}>
                            {segment.tekst}
                          </span>
                        ) : (
                          <span key={key}>{segment.tekst}</span>
                        );
                      });
                    })()
                  : '(geen output)'}
              </div>
              {teruggekeken !== null && teruggekeken !== replText && (
                <button
                  type="button"
                  className={clsx(styles.btn, styles.btnKlein, styles.nieuweUitvoer)}
                  onClick={() => setTeruggekeken(null)}
                >
                  <ArrowDown aria-hidden="true" size={14} />
                  Nieuwe uitvoer
                </button>
              )}
              <input
                type="text"
                className={styles.replInput}
                style={{ fontSize }}
                value={replInput}
                onChange={(e) => setReplInput(e.target.value)}
                onKeyDown={handleReplKeyDown}
                disabled={status !== 'connected'}
                placeholder=">>> voer een regel in"
                aria-label="Regel voor de shell"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
