import EditorHulp, { sneltoetsenCodeMirror } from '@coderius/shared/components/EditorHulp';
import Keuzelijst from '@coderius/shared/components/Keuzelijst';
import MijnProgrammas from '@coderius/shared/components/MijnProgrammas';
import { bevestig, meld } from '@coderius/shared/dialoog';
import { useOpslag } from '@coderius/shared/oefenveld/useOpslag';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Layout from '@theme/Layout';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FoutMelding from '../components/CodeRunner/FoutMelding';
import SpelConsole from '../components/CodeRunner/SpelConsole';
import { kortConsole } from '../components/CodeRunner/foutmelding';
import { detectMode } from '../components/CodeRunner/puur';
import { codeerDeelLink } from '../lib/deellink';
import {
  type Begin,
  SPEELTUIN_START,
  type SpeeltuinWerk,
  adresZonderLink,
  isEigenCode,
  kiesBegin,
  leesEigenAdres,
  neemOver,
  speeltuinOpslag,
  speeltuinProgrammas,
  standaardCode,
  zetEigenAdres,
} from '../lib/speeltuin-opslag';
import styles from './speeltuin.module.css';

// De runner-modules zijn plain JS en laden lui; hun types komen uit de bron.
type Engine = typeof import('../components/CodeRunner/engine');
type Shared = typeof import('../components/SharedRunner');
type Preset = typeof import('../components/CodeRunner/presets')['presets'][number];
type CodeEditorComponent = React.ComponentType<{
  value: string;
  onChange: (code: string) => void;
  readOnly?: boolean;
  height?: string;
  /** De fout van de laatste run: zijn regel licht op tot de code verandert. */
  fout?: { regel?: number | null; tekst?: string } | null;
  /** Ctrl+Enter in de editor. */
  onRun?: () => void;
}>;
type ConsoleLine = { text: string; isError: boolean };
type PendingRun = { code: string; mode: string; lineOffset: number; ingevoegd: number[] };

function PlaygroundInner({
  begin,
  onNeemOver,
}: { begin: Begin; onNeemOver: (werk: SpeeltuinWerk) => void }) {
  const [code, setCode] = useState(begin.code);
  const [mode, setMode] = useState<string>(begin.modus);
  const [isRunning, setIsRunning] = useState(false);
  // Telt elke start: Ctrl+Enter terwijl het spel draait, begint opnieuw.
  const [beurt, setBeurt] = useState(0);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  // De code die nu draait: de console haalt er de regel onder een
  // foutmelding uit, en kort de melding in (foutmelding.js).
  const [gespeeld, setGespeeld] = useState('');
  const consoleKort = useMemo(() => kortConsole(consoleLines, gespeeld), [consoleLines, gespeeld]);
  const presetsRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const pendingRunRef = useRef<PendingRun | null>(null);

  const ownerId = useMemo(() => 'speeltuin', []);

  // Lazy-load heavier components + the SharedRunner module (which pulls in
  // engine.js as a side-effect). Page-load stays light if the user never runs.
  const [CodeEditor, setCodeEditor] = useState<CodeEditorComponent | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [shared, setShared] = useState<Shared | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only — prewarmt Pyodide met de begincode; latere bewerkingen mogen dit niet opnieuw triggeren (dat zou de dynamic imports herladen).
  useEffect(() => {
    Promise.all([
      import('../components/CodeRunner/CodeEditor'),
      import('../components/CodeRunner/engine'),
      import('../components/CodeRunner/presets'),
      import('../components/SharedRunner'),
    ]).then(([editorMod, engineMod, presetsMod, sharedMod]) => {
      setCodeEditor(() => editorMod.default);
      setEngine(engineMod);
      setPresets(presetsMod.presets);
      setShared(sharedMod);
      // Prewarm Pyodide via SharedRunner as soon as the page is mounted.
      sharedMod.schedule(code);
    });
  }, []);

  // De code van de leerling blijft bewaard in deze browser, zoals in de
  // speeltuinen van de lessen. Code uit een gedeelde link bewaart hij niet:
  // die zou het eigen werk overschrijven.
  const veldRef = useRef<HTMLDivElement>(null);
  const huidig = useMemo<SpeeltuinWerk>(() => ({ code, modus: mode }), [code, mode]);
  const bewaard = useOpslag<SpeeltuinWerk>({
    opslag: begin.gedeeld ? null : speeltuinOpslag,
    start: SPEELTUIN_START,
    huidig,
    containerRef: veldRef,
    onHerstel: (werk) => {
      setCode(werk.code);
      setMode(werk.modus);
    },
  });
  // Lukt het bewaren niet, dan staat dat in een balk boven de code: in het
  // lege uitvoervak was de melding weg zodra een spel draaide.
  const nietBewaard =
    bewaard.stand === 'vol'
      ? 'Niet bewaard: de opslag van je browser is vol. Kopieer je code als je hem wilt houden.'
      : bewaard.stand === 'geweigerd'
        ? 'Niet bewaard: deze browser slaat hier niets op (privévenster?). Kopieer je code als je hem wilt houden.'
        : null;

  // Het adres volgt de code, zodat je hem met de link kunt delen. Wat deze
  // tab zelf schreef, onthoudt hij: herladen is dan geen gedeelde link.
  useEffect(() => {
    const timeout = setTimeout(() => {
      try {
        const params = new URLSearchParams();
        params.set('code', codeerDeelLink(code));
        params.set('mode', mode);
        window.history.replaceState(null, '', `#${params.toString()}`);
        if (!begin.gedeeld) zetEigenAdres(params.toString());
      } catch {}
    }, 500);
    return () => clearTimeout(timeout);
  }, [code, mode, begin.gedeeld]);

  // Close presets dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (presetsRef.current && !presetsRef.current.contains(e.target as Node)) {
        setPresetsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Release the shared iframe on unmount (navigation away).
  useEffect(() => {
    return () => {
      if (shared) shared.stop(ownerId);
    };
  }, [shared, ownerId]);

  const appendLine = useCallback((text: string, isError: boolean) => {
    setConsoleLines((prev) => [...prev, { text, isError }]);
  }, []);

  const handleRun = useCallback(() => {
    if (!engine || !shared || !code.trim()) return;
    setConsoleLines([]);
    setGespeeld(code);

    let userPythonCode = code;
    let lineOffset = 0;
    let ingevoegd: number[] = [];
    if (mode === 'pygame') {
      const wrapped = engine.ensureAsync(code);
      userPythonCode = wrapped.code;
      lineOffset = wrapped.lineOffset;
      ingevoegd = wrapped.ingevoegd;
    } else if (!userPythonCode.includes('start_program')) {
      userPythonCode = `${userPythonCode}\nplay.start_program()`;
    }

    pendingRunRef.current = { code: userPythonCode, mode, lineOffset, ingevoegd };
    setIsRunning(true);
    setBeurt((n) => n + 1);
  }, [code, mode, engine, shared]);

  const handleStop = useCallback(() => {
    if (shared) shared.stop(ownerId);
    setIsRunning(false);
  }, [shared, ownerId]);

  // Andere code in de editor (een voorbeeld, Reset, een bewaard programma,
  // de andere bibliotheek): het spel stopt, en de console en de melding van
  // de vorige run gaan weg. De console staat er altijd; "Fout op regel 7"
  // stond anders boven code die die regel niet heeft.
  const nieuweCode = useCallback(() => {
    handleStop();
    setConsoleLines([]);
  }, [handleStop]);

  // Fire requestRun only after the slot is in the DOM.
  // biome-ignore lint/correctness/useExhaustiveDependencies: beurt start het programma opnieuw terwijl het draait.
  useEffect(() => {
    if (!isRunning || !pendingRunRef.current || !slotRef.current || !shared) return;
    const params = pendingRunRef.current;
    pendingRunRef.current = null;
    shared.requestRun({
      ownerId,
      slotEl: slotRef.current,
      code: params.code,
      mode: params.mode,
      lineOffset: params.lineOffset,
      ingevoegd: params.ingevoegd,
      listeners: {
        onStdout: (text: string) => appendLine(text, false),
        onStderr: (text: string) => appendLine(text, true),
        onDone: () => {
          /* keep canvas visible */
        },
        onError: (msg: string, fatal: boolean) => {
          appendLine(msg, true);
          if (fatal) handleStop();
        },
        onPreempted: () => setIsRunning(false),
      },
    });
  }, [isRunning, beurt, ownerId, shared, appendLine, handleStop]);

  // Eigen code: niet de startcode en geen voorbeeld. Die gaat bij een
  // voorbeeld of Reset verloren, ook in de opslag: dan eerst vragen.
  const eigenCode = isEigenCode(
    code,
    presets.map((p) => p.code),
  );

  // Bij een gedeelde link is er niets bewaard van wat hier staat, en blijft
  // het eigen werk in de opslag onaangeroerd: dat zegt de vraag dan ook.
  async function loadPreset(preset: Preset) {
    setPresetsOpen(false);
    if (
      eigenCode &&
      !(await bevestig(
        begin.gedeeld
          ? 'Het voorbeeld vervangt de code uit de link. Je eigen bewaarde code blijft staan.'
          : 'Het voorbeeld vervangt je code, ook de versie die in deze browser bewaard is.',
        {
          titel: 'Voorbeeld laden?',
          bevestigLabel: 'Laad het voorbeeld',
          gevaarlijk: true,
        },
      ))
    )
      return;
    setCode(preset.code);
    setMode(preset.mode);
    nieuweCode();
  }

  async function handleReset() {
    if (
      eigenCode &&
      !(await bevestig(
        begin.gedeeld
          ? 'De code uit de link gaat van het scherm. Je eigen bewaarde code blijft staan.'
          : 'Je code gaat verloren, ook de versie die in deze browser bewaard is.',
        {
          titel: 'Terug naar de startcode?',
          bevestigLabel: 'Reset',
          gevaarlijk: true,
        },
      ))
    )
      return;
    bewaard.wis();
    setCode(standaardCode(mode));
    nieuweCode();
  }

  // De twee knoppen bij een gedeelde link. Wat je aan de code uit de link
  // veranderde, staat nergens bewaard: weggaan vraagt het dan eerst.
  const gedeeldBewerkt = code !== begin.code || mode !== begin.modus;

  async function naarEigenCode() {
    if (
      gedeeldBewerkt &&
      !(await bevestig(
        'Wat je aan deze code veranderd hebt, gaat verloren. Wil je het houden, kies dan Bewaar deze code als de mijne.',
        { titel: 'Naar je eigen code?', bevestigLabel: 'Naar mijn eigen code', gevaarlijk: true },
      ))
    )
      return;
    window.location.assign(adresZonderLink(window.location));
  }

  async function bewaarAlsMijne() {
    const zeker = await bevestig(
      'Deze code komt in de plaats van de code die je nu in deze browser bewaard hebt. Die komt niet terug.',
      { titel: 'Deze code bewaren als de jouwe?', bevestigLabel: 'Bewaar', gevaarlijk: true },
    );
    if (!zeker) return;
    const werk = { code, modus: mode };
    try {
      await neemOver(speeltuinOpslag, window.location.pathname, werk);
    } catch {
      await meld('Bewaren lukte niet. Je eigen bewaarde code is niet veranderd.', {
        titel: 'Niet bewaard',
      });
      return;
    }
    onNeemOver(werk);
  }

  if (!CodeEditor) {
    return <div className={styles.loading}>Speeltuin laden...</div>;
  }

  return (
    <div ref={veldRef} className={styles.playground} data-zaad={bewaard.zaad || undefined}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          {!isRunning ? (
            <button
              type="button"
              onClick={handleRun}
              className={styles.runButton}
              disabled={!code.trim()}
            >
              &#x25B6; Uitvoeren
            </button>
          ) : (
            <button type="button" onClick={handleStop} className={styles.stopButton}>
              &#x23F9; Stop
            </button>
          )}
          <Keuzelijst
            label="Bibliotheek"
            waarde={mode}
            opties={[
              { waarde: 'play', label: 'play' },
              { waarde: 'pygame', label: 'pygame-ce' },
            ]}
            onKies={(nieuw) => {
              setMode(nieuw);
              nieuweCode();
            }}
            className={styles.modeSelect}
          />
        </div>
        <div className={styles.toolbarRight}>
          <EditorHulp
            sneltoetsen={sneltoetsenCodeMirror({ uitvoeren: 'Je programma uitvoeren' })}
            className={styles.presetsButton}
          />
          <MijnProgrammas<SpeeltuinWerk>
            programmas={speeltuinProgrammas}
            huidig={huidig}
            codeVan={(werk) => werk.code}
            // Een .py-bestand zegt niet welke bibliotheek; de import wel.
            werkVanCode={(c) => ({ code: c, modus: detectMode(c) })}
            isStart={!eigenCode}
            onOpen={(werk) => {
              setCode(werk.code);
              setMode(werk.modus);
              nieuweCode();
            }}
            className={styles.presetsButton}
          />
          <div className={styles.presetsWrapper} ref={presetsRef}>
            <button
              type="button"
              onClick={() => setPresetsOpen(!presetsOpen)}
              className={styles.presetsButton}
            >
              Voorbeelden &#x25BC;
            </button>
            {presetsOpen && (
              <div className={styles.presetsDropdown}>
                {presets.map((p) => (
                  <button
                    type="button"
                    key={p.name}
                    onClick={() => loadPreset(p)}
                    className={styles.presetItem}
                  >
                    <span className={styles.presetName}>{p.name}</span>
                    <span className={styles.presetBadge}>{p.mode}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={handleReset} className={styles.resetButton}>
            Reset
          </button>
        </div>
      </div>

      {begin.gedeeld && (
        <div className={styles.balk}>
          <span>
            Deze code komt uit een link en wordt niet in deze browser bewaard. Je eigen code staat
            er nog.
          </span>
          <button type="button" className={styles.balkKnop} onClick={bewaarAlsMijne}>
            Bewaar deze code als de mijne
          </button>
          <button type="button" className={styles.balkKnop} onClick={naarEigenCode}>
            Naar mijn eigen code
          </button>
        </div>
      )}
      {nietBewaard && (
        <div className={styles.balk} role="alert">
          {nietBewaard}
        </div>
      )}

      {/* Bij een fout: de regel, de fout en links naar de uitleg. */}
      <FoutMelding fout={consoleKort.laatste} />

      {/* Split view */}
      <div className={styles.splitView}>
        <div className={styles.editorPanel}>
          <div className={styles.editorVak}>
            <CodeEditor
              value={code}
              onChange={setCode}
              readOnly={!bewaard.geladen}
              height="100%"
              fout={consoleKort.laatste}
              onRun={handleRun}
            />
          </div>
          {/* De console staat onder de code: daar kijk je naar als je
              programma een fout geeft. Hij blijft staan als het spel stopt;
              onder het spel verdween de melding van een fout bij het laden
              samen met het spel. */}
          <SpelConsole
            inhoud={consoleKort}
            className={`${styles.consolePanel}${consoleKort.fout ? ` ${styles.consoleFout}` : ''}`}
          />
        </div>
        <div className={styles.outputPanel}>
          {isRunning ? (
            <div ref={slotRef} className={styles.outputFrame} style={{ background: '#1a1a2e' }}>
              {/* SharedRunner positions its iframe over this slot */}
            </div>
          ) : (
            <div className={styles.outputPlaceholder}>
              <p>
                Klik op <strong>Uitvoeren</strong> om je code te starten
              </p>
              <p className={styles.placeholderHint}>
                Kies een voorbeeld uit het menu of schrijf je eigen code
              </p>
              {!begin.gedeeld && !nietBewaard && (
                <p className={styles.placeholderHint}>Je code blijft bewaard in deze browser.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Kiest eerst waar de speeltuin mee opent (zie kiesBegin): een link telt
// alleen als gedeeld als er eigen werk is dat hij zou overschrijven, en dat
// staat in de database.
function Playground() {
  const [begin, setBegin] = useState<Begin | null>(null);
  // Telt hoe vaak code uit een link het eigen werk werd: de speeltuin begint
  // dan opnieuw, nu met de opslag aan.
  const [overgenomen, setOvergenomen] = useState(0);
  useEffect(() => {
    let weg = false;
    kiesBegin(
      window.location.hash,
      leesEigenAdres(),
      window.location.pathname,
      speeltuinOpslag,
    ).then((gekozen) => {
      if (!weg) setBegin(gekozen);
    });
    return () => {
      weg = true;
    };
  }, []);
  if (!begin) return <div className={styles.loading}>Speeltuin laden...</div>;
  return (
    <PlaygroundInner
      key={overgenomen}
      begin={begin}
      onNeemOver={(werk) => {
        setBegin({ ...werk, gedeeld: false });
        setOvergenomen((n) => n + 1);
      }}
    />
  );
}

export default function Speeltuin() {
  return (
    <Layout title="Speeltuin" description="Probeer Python game code direct in je browser">
      <BrowserOnly fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Laden...</div>}>
        {() => <Playground />}
      </BrowserOnly>
    </Layout>
  );
}
