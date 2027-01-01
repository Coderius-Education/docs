import EditorHulp, { sneltoetsenCodeMirror } from '@coderius/shared/components/EditorHulp';
import { HulpKeuze, HulpVak } from '@coderius/shared/components/LesTabs/Hulp';
import {
  hulpBreedte,
  useInBeeld,
  useInLesTab,
  useLesHulp,
} from '@coderius/shared/components/LesTabs/paneel';
import { merkVeld } from '@coderius/shared/components/LesTabs/pasHoogte';
import { bevestig } from '@coderius/shared/dialoog';
import { useOpslag } from '@coderius/shared/oefenveld/useOpslag';
import BrowserOnly from '@docusaurus/BrowserOnly';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CodeEditor from '../CodeRunner/CodeEditor';
import FoutMelding from '../CodeRunner/FoutMelding';
import SpelConsole from '../CodeRunner/SpelConsole';
import { detectMode, ensureAsync } from '../CodeRunner/engine';
import { kortConsole } from '../CodeRunner/foutmelding';
import { requestRun, schedule, stop as sharedStop } from '../SharedRunner';
import {
  CODE_MIN,
  KLEINSTE_SPEL,
  VOOR_CONSOLE,
  codeKolom,
  spelHoogte,
  spelInBlok,
  vakNaastCode,
  veldGrenzen,
  veldInScherm,
} from './maat';
import { opslag } from './opslag';
import styles from './styles.module.css';

let nextOwnerId = 1;

function PygbagRunnerInner({ code, title, height, mode }) {
  const [editableCode, setEditableCode] = useState(code);
  const [isRunning, setIsRunning] = useState(false);
  const [consoleLines, setConsoleLines] = useState(
    /** @type {{ text: string, isError: boolean }[]} */ ([]),
  );
  // De code die nu draait, zoals hij in de editor stond: de console haalt er
  // de regel onder een foutmelding uit (foutmelding.js).
  const [gespeeld, setGespeeld] = useState('');
  const consoleKort = useMemo(() => kortConsole(consoleLines, gespeeld), [consoleLines, gespeeld]);
  const [copied, setCopied] = useState(false);
  // Telt de klikken op Speel: in een tabblad blijft de knop staan terwijl
  // het spel draait, en een tweede klik begint opnieuw.
  const [beurt, setBeurt] = useState(0);

  const ownerId = useMemo(() => nextOwnerId++, []);
  const slotRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const pendingRunRef = useRef(
    /** @type {{ code: string, mode: string, lineOffset: number, ingevoegd: number[] } | null} */ (
      null
    ),
  );

  // Determine execution mode: explicit prop > auto-detect from code
  const execMode = mode || detectMode(editableCode) || 'pygame';
  const canRunInBrowser = !!code;
  const displayHeight = height || 450;

  // In een les-tabblad staat de code links en het spel rechts (vanaf 997px,
  // in de opmaak): de code blijft te lezen terwijl het spel draait, en het
  // veld is voor en na de klik op Speel even hoog. Eerst kwam het spel op de
  // plek van de code, en versprong alles eronder. Zie maat.js voor de hoogte.
  const inTab = useInLesTab();
  const inBeeld = useInBeeld();
  const veldRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const spelRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [spel, setSpel] = useState(/** @type {number | null} */ (null));
  // De kolom van de code volgt de langste regel van de code van de les.
  const tekens = useMemo(
    () =>
      Math.max(
        0,
        ...String(code ?? '')
          .split('\n')
          .map((regel) => regel.length),
      ),
    [code],
  );
  const [kolomMaat, setKolomMaat] = useState({ deel: CODE_MIN, schaal: 1 });
  // De tip en de oplossing van de opdracht staan in het veld, op de plek van
  // het spel (zie hulpInVeld in packages/shared/plugins/les-tabs.js): de
  // knoppen Spel, Tip en Oplossing kiezen wat er naast de code staat.
  const hulp = useLesHulp();
  // De code van de leerling blijft bewaard in deze browser, zoals in de
  // oefenvelden van web en python. Eerst was hij weg bij herladen en bij de
  // volgende les; nu elke opdracht een eigen veld heeft, is dat het werk van
  // een hele les.
  const huidig = useMemo(() => ({ code: editableCode }), [editableCode]);
  const bewaard = useOpslag({
    opslag: canRunInBrowser ? opslag : null,
    start: { code: String(code ?? '') },
    huidig,
    containerRef: veldRef,
    onHerstel: (werk) => setEditableCode(werk.code),
  });
  const nietBewaard = bewaard.stand === 'vol' || bewaard.stand === 'geweigerd';
  const overOpslag = !nietBewaard
    ? 'Je code blijft bewaard in deze browser.'
    : bewaard.stand === 'vol'
      ? 'Niet bewaard: de opslag van je browser is vol. Kopieer je code als je hem wilt houden.'
      : 'Niet bewaard: deze browser slaat hier niets op (privévenster?). Kopieer je code als je hem wilt houden.';
  const [weergave, setWeergave] = useState(
    /** @type {import('@coderius/shared/components/LesTabs/Hulp').Weergave} */ ('uitvoer'),
  );
  const weergaveRef = useRef(weergave);
  weergaveRef.current = weergave;
  const [veldBreedte, setVeldBreedte] = useState(0);
  // De melding bij een fout staat boven de code en het spel. Op een breed
  // scherm is het vak van het spel zoveel lager: het veld blijft even hoog,
  // en het spel is dan al gestopt. Gemeten voor het beeld er staat, anders
  // is het veld een beeld lang te hoog.
  const meldingRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [meldingHoogte, setMeldingHoogte] = useState(0);
  const heeftMelding = !!consoleKort.laatste;
  // biome-ignore lint/correctness/useExhaustiveDependencies: de melding komt en gaat met de fout; het effect leest alleen de ref
  useLayoutEffect(() => {
    const el = meldingRef.current;
    if (!el) return setMeldingHoogte(0);
    const meet = () => setMeldingHoogte(el.offsetHeight);
    meet();
    if (typeof ResizeObserver === 'undefined') return;
    const kijker = new ResizeObserver(meet);
    kijker.observe(el);
    return () => kijker.disconnect();
  }, [heeftMelding]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: na een andere kolombreedte meet het spel zijn kolom opnieuw.
  useLayoutEffect(() => {
    const veld = veldRef.current;
    const kolom = spelRef.current;
    /** @type {HTMLElement | null | undefined} */
    const paneel = veld?.closest('[data-les-tab]');
    if (!inTab || !veld || !kolom || !paneel || typeof ResizeObserver === 'undefined') return;
    const breed = window.matchMedia('(min-width: 997px)');
    const meet = () => {
      if (kolom.clientWidth === 0) return setSpel(null);
      const maat = codeKolom(tekens, breed.matches ? veld.clientWidth : 0);
      setKolomMaat((was) => (was.deel === maat.deel && was.schaal === maat.schaal ? was : maat));
      setVeldBreedte(breed.matches ? veld.clientWidth : 0);
      // Met de tip of de oplossing open is de kolom breder (hulpBreedte), en
      // zou het spel dus hoger worden: het veld houdt de hoogte die het had,
      // anders verspringt alles eronder bij elke wissel.
      if (weergaveRef.current !== 'uitvoer') return;
      // Op een smal scherm staat het spel onder de knoppen, op de hoogte die
      // bij zijn breedte hoort: op een telefoon stond er anders een donkere
      // band onder.
      if (!breed.matches) return setSpel(spelHoogte(kolom.clientWidth, displayHeight));
      // Naast de code is het vak zoveel hoger als de console was, die daar
      // onder de code staat: het veld houdt zijn hoogte (maat.js).
      const eigen = vakNaastCode(kolom.clientWidth, displayHeight);
      // Wat er om het vak van het spel heen staat. De melding bij een fout
      // telt niet mee: het vak is dan zoveel lager (hieronder), en met de
      // melding erbij werd het dat twee keer.
      /** @type {HTMLElement | null} */
      const spelVak = kolom.querySelector('[data-play-spel]');
      const rond =
        veld.offsetHeight - (spelVak?.offsetHeight ?? 0) - (meldingRef.current?.offsetHeight ?? 0);
      // Het scherm van dit veld: de stap, of het tabblad zonder stappen.
      const stap = veld.closest('[data-les-stap]') ?? paneel;
      const teZien = (el) => el.getClientRects().length > 0;
      /** @type {NodeListOf<HTMLElement>} */
      const opScherm = stap.querySelectorAll('[data-play-veld]');
      const velden = Array.from(opScherm).filter(teZien);
      // Het paneel met een veld dat zichzelf passend maakt: de vrije ruimte
      // is van het veld, niet van een codevak ernaast (speling.ts in LesTabs).
      merkVeld(veld, paneel);
      // Een open tip of oplossing die te lang is, schuift in een eigen vak
      // (openBlokInVak in LesTabs). Wat daar buiten beeld staat, telt mee:
      // de uitkomst mag niet veranderen door wat dat vak al heeft gedaan.
      let verborgen = 0;
      for (const vak of stap.querySelectorAll('details[open] [style*="max-height"]'))
        if (teZien(vak)) verborgen += Math.max(0, vak.scrollHeight - vak.clientHeight);
      const onderkant = paneel.getBoundingClientRect().bottom + window.scrollY + verborgen;
      const scherm = window.innerHeight;
      const blok = veld.closest('details');
      if (blok) {
        // In een open oplossing: van een veld van 380 pixels in een vak van
        // 280 was nog de onderste helft te zien. Het veld neemt daarom zelf
        // de ruimte die er op het scherm over is.
        if (velden.filter((v) => blok.contains(v)).length !== 1) return setSpel(eigen);
        return setSpel(
          spelInBlok({ scherm, zonderVeld: onderkant - veld.offsetHeight, rond, eigen }),
        );
      }
      // Alleen een veld dat het enige op zijn scherm is, neemt de ruimte van
      // dat scherm: twee velden die elk meten wat de ander overlaat, duwen
      // elkaar naar hun ondergrens.
      const buiten = velden.filter((v) => !v.closest('details'));
      if (buiten.length !== 1) return setSpel(eigen);
      // Klapt er op dit scherm iets open (de voorkennis, een tip, de
      // oplossing), dan staat het veld ruimte af. Eerst hield het zijn volle
      // hoogte: met de oplossing open was bijna de helft van de schermen
      // tot 240 pixels te lang. Staat er in de oplossing zelf een veld, dan
      // krijgt dat eerst zijn kleinste maat; wat er dan over is, is voor dit
      // veld. Zo rekenen de twee niet op elkaars hoogte.
      const binnen = velden.filter((v) => v.closest('details'));
      const anderen = binnen.reduce((som, v) => som + v.offsetHeight, 0);
      const { min, max } = veldGrenzen(kolom.clientWidth, rond);
      setSpel(
        veldInScherm({
          scherm,
          zonderVeld: onderkant - veld.offsetHeight - anderen,
          nodigVoorAnderen: binnen.length * (rond + KLEINSTE_SPEL + VOOR_CONSOLE),
          min,
          max,
        }) - rond,
      );
    };
    meet();
    const kijker = new ResizeObserver(meet);
    kijker.observe(paneel);
    window.addEventListener('resize', meet);
    breed.addEventListener('change', meet);
    return () => {
      kijker.disconnect();
      window.removeEventListener('resize', meet);
      breed.removeEventListener('change', meet);
    };
  }, [inTab, displayHeight, tekens, kolomMaat.deel, weergave]);

  // Tell SharedRunner about this code at mount so its iframe boots with the
  // superset of needed packages.
  useEffect(() => {
    if (canRunInBrowser) schedule(code);
  }, [canRunInBrowser, code]);

  // Stop our run if the component unmounts (page navigation, etc).
  useEffect(() => () => sharedStop(ownerId), [ownerId]);

  const appendLine = useCallback((text, isError) => {
    setConsoleLines((prev) => [...prev, { text, isError }]);
  }, []);

  function handleCopy() {
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(editableCode)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch(() => {});
    }
  }

  // Terug naar de startcode. Dat gooit ook weg wat er bewaard is, en dat komt
  // niet terug: dan eerst vragen.
  async function handleReset() {
    const zeker = await bevestig(
      'Je code in dit veld gaat verloren, ook de versie die in deze browser bewaard is.',
      { titel: 'Terug naar de startcode?', bevestigLabel: 'Reset', gevaarlijk: true },
    );
    if (!zeker) return;
    bewaard.wis();
    setEditableCode(code);
    // De melding van de vorige run gaat over code die er niet meer staat.
    setConsoleLines([]);
  }

  /** Speelt code af in het vak van dit veld: die van de leerling, of de oplossing. */
  function speel(bron, melding) {
    setConsoleLines(melding ? [{ text: `${melding}\n`, isError: false }] : []);
    setGespeeld(bron);

    // Prepare code per mode. Play-mode appends start_program() if missing;
    // pygame-mode wraps user code in async main and exposes a line offset
    // so the iframe can correct traceback line numbers.
    const soort = mode || detectMode(bron) || 'pygame';
    let userPythonCode = bron;
    let lineOffset = 0;
    let ingevoegd = [];
    if (soort === 'pygame') {
      const wrapped = ensureAsync(bron);
      userPythonCode = wrapped.code;
      lineOffset = wrapped.lineOffset;
      ingevoegd = wrapped.ingevoegd;
    } else if (!userPythonCode.includes('start_program')) {
      userPythonCode = `${userPythonCode}\nplay.start_program()`;
    }

    // Park the run params until React has rendered the slot div (effect below).
    pendingRunRef.current = { code: userPythonCode, mode: soort, lineOffset, ingevoegd };
    setIsRunning(true);
    setBeurt((n) => n + 1);
  }

  function handleRun() {
    setWeergave('uitvoer');
    speel(editableCode);
  }

  // De oplossing speelt in hetzelfde vak, zonder de code van de leerling aan
  // te raken. De console zegt wat er draait: het spel ziet er anders net zo
  // uit als dat van hemzelf.
  function speelOplossing() {
    if (!hulp) return;
    setWeergave('uitvoer');
    speel(hulp.code, 'Dit is de oplossing van de les, niet jouw code.');
  }

  // Het spel stoppen: het spelvenster (SharedRunner) laat zijn vak los, en het
  // veld weet dat er niets meer draait. Op één plek, voor de knop Stop, een
  // tabblad of uitklapblok dat dichtgaat, en een fout waarna niets meer draait.
  const stopSpel = useCallback(() => {
    sharedStop(ownerId);
    setIsRunning(false);
  }, [ownerId]);

  // Fire the run only AFTER the slot is in the DOM — otherwise slotRef.current
  // is null and SharedRunner has no anchor to position over.
  // biome-ignore lint/correctness/useExhaustiveDependencies: beurt start het spel opnieuw bij een tweede klik op Speel.
  useEffect(() => {
    if (!isRunning || !pendingRunRef.current || !slotRef.current) return;
    const { code, mode, lineOffset, ingevoegd } = pendingRunRef.current;
    pendingRunRef.current = null;
    requestRun({
      ownerId,
      slotEl: slotRef.current,
      code,
      mode,
      lineOffset,
      ingevoegd,
      listeners: {
        onStdout: (text) => appendLine(text, false),
        onStderr: (text) => appendLine(text, true),
        onDone: () => {
          /* keep canvas visible until user stops */
        },
        onError: (msg, fatal) => {
          appendLine(msg, true);
          // Na een fatale fout (Pyodide start niet) draait er niets meer. In
          // een tabblad blijft het vak van het spel staan: zonder het venster
          // los te laten bleef dat over de tekst "Klik op Speel in browser"
          // hangen, zonder knop Stop om het weg te krijgen.
          if (fatal) stopSpel();
        },
        onPreempted: () => setIsRunning(false),
      },
    });
    // Op een smal scherm staat het spel onder de code en de knoppen: breng
    // het in beeld, anders begint het onder de rand van het scherm.
    if (inTab && window.matchMedia && !window.matchMedia('(min-width: 997px)').matches)
      slotRef.current.scrollIntoView?.({ block: 'nearest' });
  }, [isRunning, beurt, ownerId, appendLine, stopSpel, inTab]);

  const handleStop = stopSpel;

  // Het spel draait in een iframe die los van de pagina boven dit veld
  // zweeft (SharedRunner). Gaat het tabblad of de stap van dit veld dicht,
  // of het uitklapblok eromheen, dan bleef hij op de oude plek hangen, over
  // het volgende scherm heen. Dan stopt het spel.
  useEffect(() => {
    if (!inBeeld) stopSpel();
  }, [inBeeld, stopSpel]);
  useEffect(() => {
    const blok = veldRef.current?.closest('details');
    if (!blok) return;
    const dicht = () => {
      if (!blok.open) stopSpel();
    };
    blok.addEventListener('toggle', dicht);
    return () => blok.removeEventListener('toggle', dicht);
  }, [stopSpel]);

  const kop = (
    <div className={styles.header}>
      <span className={styles.title}>{title || 'Python Game'}</span>
      {isRunning ? (
        <button type="button" onClick={handleStop} className={styles.stopButton}>
          &#x23F9; Stop
        </button>
      ) : (
        <span className={styles.badge}>{execMode === 'play' ? 'play' : 'pygame-ce'}</span>
      )}
    </div>
  );
  const editor = (
    <div className={styles.codeSection}>
      {/* Tot de bewaarde code er is, valt er niet te typen: wat de leerling
          dan typte, zou verdwijnen op het moment dat zijn werk terugkomt. */}
      <CodeEditor
        value={editableCode}
        onChange={setEditableCode}
        readOnly={!bewaard.geladen}
        height="auto"
        fout={consoleKort.laatste}
        onRun={canRunInBrowser ? handleRun : undefined}
      />
    </div>
  );
  const acties = (
    <div className={styles.actions}>
      {canRunInBrowser && (
        <button type="button" onClick={handleRun} className={styles.playButton}>
          &#x25B6; {isRunning ? 'Opnieuw spelen' : 'Speel in browser'}
        </button>
      )}
      {inTab && !title && isRunning && (
        <button type="button" onClick={handleStop} className={styles.stopButton}>
          &#x23F9; Stop
        </button>
      )}
      <button type="button" onClick={handleCopy} className={styles.copyButton}>
        {copied ? '✓ Gekopieerd' : 'Kopieer code'}
      </button>
      <EditorHulp
        sneltoetsen={sneltoetsenCodeMirror({
          uitvoeren: canRunInBrowser ? 'Je spel spelen' : undefined,
        })}
        className={styles.copyButton}
      />
      {/* Alleen als er iets terug te zetten valt: de rij blijft kort. */}
      {editableCode !== code && (
        <button type="button" onClick={handleReset} className={styles.copyButton}>
          Reset
        </button>
      )}
    </div>
  );
  // In een tabblad staat de console onder de code (de opmaak). Wat hij
  // neemt, gaat van de code af, zodat het veld even hoog blijft. Bij een
  // fout staat de hele melding hier; waar het op neerkomt, staat boven het
  // veld (melding hieronder).
  const console_ = (
    <SpelConsole
      inhoud={consoleKort}
      className={`${styles.consolePanel}${consoleKort.fout ? ` ${styles.consoleFout}` : ''}`}
    />
  );

  // De melding boven het veld, alleen bij een fout: de regel, de fout en
  // links naar de uitleg (FoutMelding).
  const melding = <FoutMelding fout={consoleKort.laatste} vakRef={meldingRef} />;

  const toontHulp = !!hulp && weergave !== 'uitvoer';
  // Met de tip of de oplossing open krijgt die de breedte die zijn langste
  // regel code nodig heeft; de code van de leerling levert zolang in.
  const kolommen =
    toontHulp && veldBreedte
      ? `minmax(0, 1fr) ${hulpBreedte(
          weergave === 'tip' ? hulp.tipTekens : hulp.tekens,
          veldBreedte,
          { minDeel: 1 - kolomMaat.deel },
        )}px`
      : `minmax(0, ${kolomMaat.deel}fr) minmax(0, ${1 - kolomMaat.deel}fr)`;

  // Naast de code (veldBreedte is er alleen op een breed scherm) gaat de
  // melding van het vak van het spel af; op een smal scherm staat het spel
  // onder de code en wordt het veld zoveel hoger.
  const vakHoogte =
    spel != null && veldBreedte > 0 ? Math.max(0, spel - meldingHoogte) : (spel ?? displayHeight);

  if (inTab) {
    // Code en spel staan allebei in de pagina; de opmaak zet ze op een breed
    // scherm naast elkaar, en op een smal scherm het spel onder de code.
    // De balk met de titel vervalt als de les geen titel geeft (geen enkele
    // les doet dat): "Python Game" boven elk veld kostte elk scherm 37
    // pixels, en in een open oplossing schoof de knop Stop erdoor uit beeld.
    // Stop staat dan naast de knop waarmee het spel begon.
    return (
      <div
        ref={veldRef}
        data-play-veld=""
        data-zaad={bewaard.zaad || undefined}
        className={`${styles.runner} ${styles.inTab}${isRunning ? ` ${styles.loopt}` : ''}${hulp ? ` ${styles.metHulp}` : ''}`}
        style={/** @type {React.CSSProperties} */ ({ '--play-code-schaal': kolomMaat.schaal })}
      >
        {title && kop}
        {melding}
        <div className={styles.werkvlak} style={{ gridTemplateColumns: kolommen }}>
          <div className={styles.codeKolom}>
            <div className={styles.codeBinnen}>{editor}</div>
          </div>
          {acties}
          <div ref={spelRef} className={styles.spelKolom}>
            {hulp && <HulpKeuze hulp={hulp} weergave={weergave} kies={setWeergave} eerste="Spel" />}
            <div className={styles.spelVlak}>
              <div className={toontHulp ? styles.wegVoorHulp : undefined}>
                <div
                  ref={slotRef}
                  data-play-spel=""
                  className={styles.canvasArea}
                  style={{ height: vakHoogte, background: '#1a1a2e' }}
                >
                  {/* Het zwevende spelvenster (SharedRunner) volgt dit vak. */}
                  {!isRunning && canRunInBrowser && (
                    <p className={styles.wacht}>
                      Klik op Speel in browser. Het spel verschijnt hier.
                      {/* Wat nodig is om het veld te gebruiken, zegt het veld zelf. */}
                      <span className={styles.bewaart}>{overOpslag}</span>
                    </p>
                  )}
                </div>
              </div>
              {hulp?.tip && (
                <div className={styles.hulpLaag} hidden={weergave !== 'tip'}>
                  <HulpVak soort="tip" open={weergave === 'tip'}>
                    {hulp.tip}
                  </HulpVak>
                </div>
              )}
              {hulp?.antwoord && (
                <div className={styles.hulpLaag} hidden={weergave !== 'antwoord'}>
                  <HulpVak soort="antwoord" open={weergave === 'antwoord'}>
                    {hulp.antwoord}
                    {hulp.code && (
                      <button
                        type="button"
                        onClick={speelOplossing}
                        className={styles.oplossingKnop}
                        title="Je eigen code blijft staan"
                      >
                        &#x25B6; Speel {hulp.naam === 'antwoord' ? 'het antwoord' : 'de oplossing'}
                      </button>
                    )}
                  </HulpVak>
                </div>
              )}
            </div>
          </div>
          {/* Na het spel in de bron: op een smal scherm staat de console
              onder het spel. Op een breed scherm zet de opmaak hem onder de
              code. */}
          {console_}
        </div>
      </div>
    );
  }

  return (
    <div ref={veldRef} className={styles.runner} data-zaad={bewaard.zaad || undefined}>
      {kop}
      {melding}
      {isRunning ? (
        <>
          <div
            ref={slotRef}
            className={styles.canvasArea}
            style={{ height: displayHeight, background: '#1a1a2e' }}
          >
            {/* SharedRunner positions its iframe over this slot via fixed CSS */}
          </div>
          {console_}
        </>
      ) : (
        <>
          {editor}
          {acties}
        </>
      )}
    </div>
  );
}

// Tot de pagina in de browser draait, staat de code er al: de les is zo ook
// zonder JavaScript te lezen, en het veld springt bij het laden niet van één
// regel ("Spel laden...") naar zijn volle hoogte.
function Wacht({ code, title }) {
  // De tip en de oplossing staan ook in de HTML van de build: een link erin
  // moet de controle van de links kunnen vinden.
  const hulp = useLesHulp();
  return (
    <div className={styles.runner}>
      <div className={styles.header}>
        <span className={styles.title}>{title || 'Python Game'}</span>
      </div>
      <pre className={styles.wachtCode}>
        <code>{code}</code>
      </pre>
      {hulp?.tip && (
        <details>
          <summary>Tip</summary>
          {hulp.tip}
        </details>
      )}
      {hulp?.antwoord && (
        <details>
          <summary>{hulp.naam === 'antwoord' ? 'Antwoord' : 'Oplossing'}</summary>
          {hulp.antwoord}
        </details>
      )}
    </div>
  );
}

export default function PygbagRunner(props) {
  return (
    <BrowserOnly fallback={<Wacht code={props.code} title={props.title} />}>
      {() => <PygbagRunnerInner {...props} />}
    </BrowserOnly>
  );
}
