import { HighlightedEditor } from '@coderius/python-runner/HighlightedEditor';
import type {
  Opname,
  PyodideInterface as StapPyodide,
} from '@coderius/python-runner/PyodideProvider';
import {
  filterTraceback,
  foutVoorMelding,
  tracePython,
} from '@coderius/python-runner/PyodideProvider';
import Stapper from '@coderius/python-runner/Stapper';
import EditorHulp, { SNELTOETSEN_PYTHON } from '@coderius/shared/components/EditorHulp';
import FoutMelding, { type Fout } from '@coderius/shared/components/FoutMelding';
import { HulpKeuze, HulpVak, type Weergave } from '@coderius/shared/components/LesTabs/Hulp';
import { useInLesTab, useLesDoel, useLesHulp } from '@coderius/shared/components/LesTabs/paneel';
import { meetRuimte, pasHoogte } from '@coderius/shared/components/LesTabs/pasHoogte';
import useBaseUrl from '@docusaurus/useBaseUrl';
import clsx from 'clsx';
import type React from 'react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FOUT_UITLEG } from '../../data/foutuitleg';
import ParseTree from '../ParseTree';
import { type Getiteld, leesBomen } from '../ParseTree/boom';
import { codeSchaal } from './breedte';
import { VAN_DE_RUNNER, draaiInVerseMain } from './draai';
import { heeftMatplotlibNodig } from './matplotlib';
import { naStappen } from './naStappen';
import { MIN_REGELS, editorHoogte, rondOm, veldOpmaak } from './opmaak';
import styles from './styles.module.css';
import {
  type PyodideInterface,
  hasPyodideStarted,
  loadPyodideOnce,
  warmupPyodide,
} from './usePyodide';
import { verborgenCode as haalVerborgen } from './verborgen';

// Approximate textarea-rows → pixel-height mapping. Matches the editor's
// line-height (1.5) × font-size (0.9rem ≈ 14.4px) plus vertical padding
// (0.85rem × 2 ≈ 27px). Used so callers can keep passing `rows` props.
const LINE_HEIGHT_PX = 22;
const EDITOR_PADDING_PX = 28;
/** De hoogte van de werkbalk, tot hij gemeten is. */
const BALK = 40;
/** De rand van het veld, boven en onder: die telt mee in zijn hoogte. */
const RAND = 2;
/**
 * Lager wordt het veld in een tabblad niet: de werkbalk en de editor met zijn
 * minimum aan regels (opmaak.ts). Een scherm dat dan niet past, splits je.
 */
const MIN_VELD = BALK + editorHoogte(MIN_REGELS) + 2 * RAND;

export type PyRunnerProps = {
  initialCode?: string;
  children?: string;
  editable?: boolean;
  packages?: string[];
  rows?: number;
  /**
   * Naam van code die vóór de zichtbare code draait maar niet in de editor
   * staat (zie ./verborgen/index.ts): een parser-motor, negen kant-en-klare
   * functies. Onder de editor uitklapbaar en alleen-lezen. Zet de prop vóór
   * initialCode, want zo leest scripts/draai-python-blokken.py hem.
   */
  verborgen?: string;
};

const MATPLOTLIB_SETUP = `
import matplotlib
matplotlib.use('AGG')
import matplotlib.pyplot as _coderius_plt
import io as _coderius_io, base64 as _coderius_b64

# plt.show() kan niets tonen met de AGG-backend en geeft dan een
# UserWarning op stderr die leerlingen als foutmelding zien. De plots
# worden na afloop via _coderius_collect_plots opgehaald, dus show()
# mag een no-op zijn.
_coderius_plt.show = lambda *args, **kwargs: None

def _coderius_collect_plots():
    images = []
    for num in _coderius_plt.get_fignums():
        fig = _coderius_plt.figure(num)
        buf = _coderius_io.BytesIO()
        fig.savefig(buf, format='png', bbox_inches='tight')
        images.append(_coderius_b64.b64encode(buf.getvalue()).decode('ascii'))
    _coderius_plt.close('all')
    return images
`;

function dedent(code: string): string {
  const lines = code.replace(/^\n/, '').replace(/\s+$/, '').split('\n');
  const indents = lines
    .filter((l) => l.trim().length > 0)
    .map((l) => l.match(/^[ \t]*/)?.[0].length ?? 0);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min)).join('\n');
}

export default function PyRunnerImpl({
  initialCode,
  children,
  editable = true,
  packages,
  rows = 10,
  verborgen,
}: PyRunnerProps): React.ReactElement {
  const source = useMemo(() => dedent(initialCode ?? children ?? ''), [initialCode, children]);
  const verborgenCode = useMemo(
    () => (verborgen ? haalVerborgen(verborgen).trim() : null),
    [verborgen],
  );
  const [code, setCode] = useState(source);
  const [status, setStatus] = useState<'idle' | 'loading' | 'running' | 'done' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [stdout, setStdout] = useState<string>('');
  const [stderr, setStderr] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  // Waar de fout van de laatste run op neerkomt: voor de melding boven het
  // veld, met links naar de uitleg (FoutMelding). De tekst van de fout staat
  // ook in de uitvoer.
  const [fout, setFout] = useState<Fout | null>(null);
  const [plots, setPlots] = useState<string[]>([]);
  const [bomen, setBomen] = useState<Getiteld[]>([]);
  const [toonBomen, setToonBomen] = useState(false);
  const [opname, setOpname] = useState<Opname | null>(null);
  // De code van het moment van opnemen: de leerling mag intussen doortypen,
  // en dan zouden de regelnummers uit de opname naar de verkeerde regels wijzen.
  const [opnameCode, setOpnameCode] = useState('');
  const pyodideRef = useRef<PyodideInterface | null>(null);
  const matplotlibLoadedRef = useRef(false);
  const pyodideIndexURL = useBaseUrl('/pyodide/');

  // In een les-tabblad moet het paneel op het scherm passen, zoals de
  // CodeExercise van de python-cursus: op een breed scherm staat de uitvoer
  // naast de code, en het veld is niet hoger dan wat er na de rest van het
  // paneel overblijft (pasHoogte.ts). Langere code schuift in de editor, een
  // lange uitvoer in zijn eigen vak.
  const inTab = useInLesTab();
  const veldRef = useRef<HTMLDivElement>(null);
  const balkRef = useRef<HTMLDivElement>(null);
  // De code die al klaarstaat: een knop in de werkbalk, en open een vak onder
  // de editor. Eerst was het een uitklapblok onder de editor, en die regel
  // (34 pixels) maakte zestien schermen Aan de slag van de route machine
  // learning op 1280×720 te lang.
  const verborgenRef = useRef<HTMLDivElement>(null);
  const [toonKlaar, setToonKlaar] = useState(false);
  const klaarId = useId();
  const codeVakRef = useRef<HTMLDivElement>(null);
  const [veldHoogte, setVeldHoogte] = useState<number | null>(null);
  const [veldBreedte, setVeldBreedte] = useState<number | null>(null);
  const stapt = opname !== null;
  // De melding bij een fout staat boven de code en de uitvoer. In een
  // tabblad gaat zijn hoogte van de editor en de uitvoer af (veldOpmaak):
  // het veld wordt er niet hoger van dan op het scherm past. Gemeten voor
  // het beeld er staat, anders is het veld een beeld lang te hoog.
  const meldingRef = useRef<HTMLDivElement>(null);
  const [meldingHoogte, setMeldingHoogte] = useState(0);
  const heeftMelding = fout !== null;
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
  useLayoutEffect(() => {
    const veld = veldRef.current;
    const paneel = veld?.closest<HTMLElement>('[data-les-tab]');
    if (!inTab || !veld || !paneel || typeof ResizeObserver === 'undefined') return;
    const breed = window.matchMedia('(min-width: 997px)');
    const meet = () => {
      // Op een smal scherm scrolt de leerling, en staat de uitvoer onder de
      // code: dan zegt de ruimte in het paneel niets over het veld.
      if (!breed.matches) {
        setVeldBreedte(null);
        return setVeldHoogte(null);
      }
      // Een veld in een dicht tabblad heeft geen maten.
      if (veld.clientWidth === 0) return;
      setVeldBreedte(veld.clientWidth);
      if (stapt) return;
      const ruimte = meetRuimte(veld, paneel, Number.POSITIVE_INFINITY);
      if (ruimte) setVeldHoogte(pasHoogte(ruimte, MIN_VELD));
    };
    meet();
    const kijker = new ResizeObserver(meet);
    kijker.observe(paneel);
    // Ook het veld zelf: zijn breedte kan veranderen zonder dat het paneel
    // hoger of lager wordt (de schuifbalk van de pagina, de lessenlijst die
    // laadt). Met een te brede meting bleven de letters gewoon, en brak een
    // regel van 95 tekens af. Kleinere letters veranderen de breedte niet.
    kijker.observe(veld);
    window.addEventListener('resize', meet);
    breed.addEventListener('change', meet);
    return () => {
      kijker.disconnect();
      window.removeEventListener('resize', meet);
      breed.removeEventListener('change', meet);
    };
  }, [inTab, stapt]);

  const needsMatplotlib = useMemo(
    () => heeftMatplotlibNodig(code, verborgenCode),
    [code, verborgenCode],
  );
  // Of het veld een grafiek tekent, voor de opmaak: uit de startcode, net als
  // naast of onder (opmaak.ts), zodat het veld niet verspringt onder het typen.
  const tekentGrafiek = useMemo(
    () => heeftMatplotlibNodig(source, verborgenCode),
    [source, verborgenCode],
  );
  // Wat de opdracht moet opleveren (de verwachte uitvoer): <LesVeld> zet het
  // om het veld, en het veld toont het onder de uitvoer van de leerling.
  const doel = useLesDoel();
  // En de tip en het antwoord van de opdracht, op de plek van de uitvoer: de
  // code van de leerling blijft ernaast staan (Hulp.tsx). Als uitklapblok
  // onder het veld kreeg een open antwoord alleen de ruimte die overbleef.
  // Een antwoord bouwt hier vaak voort op de editor ("Dit vervangt …"), dus
  // het veld voert het niet uit.
  const hulp = useLesHulp();
  const [weergave, setWeergave] = useState<Weergave>('uitvoer');
  const hulpOpen = hulp !== null && weergave !== 'uitvoer';
  // Het veld wordt niet lager als de leerling naar een korte tip wisselt:
  // dan versprong alles wat eronder staat. De kolom naast de code houdt de
  // grootste hoogte die hij had.
  const kolomRef = useRef<HTMLDivElement>(null);
  const [kolomMin, setKolomMin] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: een andere maat van het veld begint opnieuw.
  useLayoutEffect(() => setKolomMin(0), [veldHoogte, veldBreedte]);
  useLayoutEffect(() => {
    if (!hulp || veldHoogte === null) return;
    const hoogte = kolomRef.current?.offsetHeight ?? 0;
    if (hoogte > kolomMin) setKolomMin(hoogte);
  });

  // Start de Pyodide-download op de achtergrond zodra de pagina idle is, zodat
  // de eerste "Voer uit" (bijna) direct start. Wheels voor matplotlib worden
  // alleen meegewarmd als de startercode ze nodig heeft (dat is ~39 MB extra,
  // gerechtvaardigd op matplotlib-lespagina's, verspilling elders).
  useEffect(() => {
    // Dezelfde test als bij het draaien, met de verborgen code erbij: de
    // plaatjes van k-buren en het perceptron tekenen alleen in verborgen code.
    const wantsMatplotlib = heeftMatplotlibNodig(source, verborgenCode);
    const warmPackages = [...(packages ?? []), ...(wantsMatplotlib ? ['matplotlib'] : [])];
    warmupPyodide(pyodideIndexURL, warmPackages.length > 0 ? warmPackages : undefined);
  }, [source, verborgenCode, packages, pyodideIndexURL]);

  // De gedeelde voorbereiding van uitvoeren én opnemen: Pyodide laden,
  // pakketten binnenhalen, matplotlib op de AGG-backend zetten. Eén plek,
  // zodat de run- en opnameroute nooit een verschillende omgeving krijgen.
  const maakKlaar = useCallback(async () => {
    if (!pyodideRef.current) {
      setStatus('loading');
      setStatusMsg(
        hasPyodideStarted() ? 'Python wordt geladen…' : 'Python wordt geladen (eenmalig, ~14 MB)…',
      );
      pyodideRef.current = await loadPyodideOnce(pyodideIndexURL);
    }
    const py = pyodideRef.current;

    // Let op: geen [...set]-spread hier. Docusaurus compileert spreads in
    // loose mode naar [].concat(set), waardoor de Set als één element
    // doorgegeven wordt en pyodide's loadPackage crasht ("t.replace is
    // not a function"). Array.from werkt wel op een Set.
    const extraPackages = new Set<string>(packages ?? []);
    if (needsMatplotlib) extraPackages.add('matplotlib');
    if (extraPackages.size > 0) {
      const packageList = Array.from(extraPackages);
      setStatus('loading');
      setStatusMsg(`Pakketten laden: ${packageList.join(', ')}…`);
      await py.loadPackage(packageList);
    }
    if (needsMatplotlib && !matplotlibLoadedRef.current) {
      await py.runPythonAsync(MATPLOTLIB_SETUP, { filename: VAN_DE_RUNNER });
      matplotlibLoadedRef.current = true;
    }
    return py;
  }, [needsMatplotlib, packages, pyodideIndexURL]);

  const handleRun = useCallback(async () => {
    setStdout('');
    setStderr('');
    setErrorMsg('');
    setFout(null);
    setPlots([]);
    setBomen([]);
    setOpname(null);
    setWeergave('uitvoer');
    // Buiten de try: wat het programma printte voordat het omviel, blijft
    // staan. Eerst was dat weg, en zag de leerling alleen de fout.
    let out = '';
    let err = '';
    // Pas vanaf hier draait de code van de leerling. Mislukt het klaarzetten
    // (Pyodide of matplotlib laadt niet), dan is dat geen fout in zijn code:
    // de fout staat in de uitvoer, zonder melding met uitleg erboven.
    let gestart = false;
    try {
      const py = await maakKlaar();

      py.setStdout({
        batched: (s) => {
          out += `${s}\n`;
        },
      });
      py.setStderr({
        batched: (s) => {
          // Eenmalige, onschuldige melding bij de eerste matplotlib-import;
          // voor leerlingen alleen maar ruis.
          if (s.includes('building the font cache')) return;
          err += `${s}\n`;
        },
      });

      setStatus('running');
      setStatusMsg('Bezig met uitvoeren…');
      gestart = true;
      const bomenJson = await draaiInVerseMain(py, code, verborgenCode);

      if (needsMatplotlib && matplotlibLoadedRef.current) {
        const result = await py.runPythonAsync('_coderius_collect_plots()', {
          filename: VAN_DE_RUNNER,
        });
        const arr =
          // @ts-expect-error PyProxy has toJs
          typeof result?.toJs === 'function' ? result.toJs() : (result as string[]);
        if (Array.isArray(arr) && arr.length > 0) setPlots(arr as string[]);
      }
      const gevonden = leesBomen(JSON.parse(bomenJson));
      setBomen(gevonden);

      setStdout(out);
      setStderr(err);
      setStatus('done');
      setStatusMsg(err ? 'Klaar — met meldingen' : 'Klaar');
    } catch (e: unknown) {
      const raw = e instanceof Error ? e.message : String(e);
      setStdout(out);
      setStderr(err);
      setErrorMsg(filterTraceback(raw));
      setFout(gestart ? foutVoorMelding(raw) : null);
      setStatus('error');
      setStatusMsg('Er ging iets mis');
    }
  }, [code, maakKlaar, needsMatplotlib, verborgenCode]);

  // Zelfde voorbereiding als handleRun (maakKlaar), maar dan opnemen met
  // tracePython in plaats van draaien: de leerling bladert daarna per regel
  // door de variabelen en de uitvoer, net als in de python-cursus. De opnemer
  // draait de code onder een eigen bestandsnaam, dus de regelnummers kloppen
  // exact met de editor.
  const handleStap = useCallback(async () => {
    setStdout('');
    setStderr('');
    setErrorMsg('');
    setFout(null);
    setPlots([]);
    setBomen([]);
    setOpname(null);
    setWeergave('uitvoer');
    try {
      const py = await maakKlaar();

      setStatus('running');
      setStatusMsg('Bezig met opnemen…');
      setOpnameCode(code);
      try {
        // Het echte pyodide-object heeft ook setStdin; het smalle type niet.
        setOpname(
          await tracePython(py as unknown as StapPyodide, code, verborgenCode ?? undefined),
        );
      } finally {
        // De opname toont geen plots, maar de code heeft ze wel geregistreerd
        // — in de gedeelde Pyodide. Zonder opruimen zou de eerstvolgende
        // "Voer uit" (ook van een andere runner op de pagina) ze als
        // achtergebleven figuren erbij tonen.
        if (needsMatplotlib && matplotlibLoadedRef.current) {
          await py.runPythonAsync("_coderius_plt.close('all')", { filename: VAN_DE_RUNNER });
        }
      }
      setStatus('done');
      setStatusMsg('Klaar');
    } catch (e: unknown) {
      const raw = e instanceof Error ? e.message : String(e);
      setErrorMsg(filterTraceback(raw));
      setStatus('error');
      setStatusMsg('Er ging iets mis');
    }
  }, [code, maakKlaar, needsMatplotlib, verborgenCode]);

  // Tab en Shift+Tab regelt HighlightedEditor zelf; hier alleen Ctrl+Enter.
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRun();
      }
    },
    [handleRun],
  );

  const handleReset = useCallback(() => {
    setCode(source);
    setStdout('');
    setStderr('');
    setErrorMsg('');
    // De melding van de vorige run gaat over code die er niet meer staat.
    setFout(null);
    setPlots([]);
    setBomen([]);
    setToonBomen(false);
    setOpname(null);
    setStatus('idle');
    setStatusMsg('');
  }, [source]);

  const busy = status === 'loading' || status === 'running';
  const hasOutput =
    stdout.length > 0 ||
    stderr.length > 0 ||
    errorMsg.length > 0 ||
    plots.length > 0 ||
    bomen.length > 0;

  const minEditor = rows * LINE_HEIGHT_PX + EDITOR_PADDING_PX;
  // Wat er in het codevak naast de editor staat en de ruimte eromheen.
  // Gemeten, want eerst telde alleen het blok met de klaargezette code, en dan
  // was elk scherm met zo'n runner nog 14 tot 22 pixels te lang. De code die
  // al klaarstaat telt niet als de leerling hem opent: dan groeit het paneel,
  // zoals bij een tip die open staat. Gemeten tot de onderkant van de inhoud,
  // niet van het vak (rondOm in opmaak.ts).
  const rondDeEditor = () => {
    const vak = codeVakRef.current;
    const editor = vak?.firstElementChild as HTMLElement | null | undefined;
    const laatste = vak?.lastElementChild as HTMLElement | null | undefined;
    if (!vak || !editor || !laatste) return 0;
    const blok = verborgenRef.current;
    const open = blok
      ? blok.offsetHeight + (Number.parseFloat(getComputedStyle(blok).marginTop) || 0)
      : 0;
    const e = editor.getBoundingClientRect();
    return rondOm({
      vakBoven: vak.getBoundingClientRect().top,
      editorBoven: e.top,
      editorOnder: e.bottom,
      inhoudOnder:
        laatste.getBoundingClientRect().bottom +
        (Number.parseFloat(getComputedStyle(laatste).marginBottom) || 0),
      open,
    });
  };
  // Naast of onder, de grootte van de letters en de hoogte van editor en
  // uitvoer (opmaak.ts): uit de startcode, en met een ondergrens voor de editor.
  const balk = balkRef.current?.offsetHeight ?? BALK;
  const opmaak = veldOpmaak({
    code: source,
    breedte: veldBreedte,
    ruimte: veldHoogte === null ? null : veldHoogte - balk - rondDeEditor() - 2 * RAND,
    melding: meldingHoogte,
    plaatjes: tekentGrafiek,
    hulp: hulpOpen,
    hulpTekens: weergave === 'tip' ? hulp?.tipTekens : hulp?.tekens,
  });
  const { naast, schaal, editorMax } = opmaak;
  const onder = inTab && opmaak.onder;
  // De klaargezette code staat in dezelfde kolom: zijn eigen lettergrootte,
  // en een regel die ook zo niet past, schuift (afbreken={false}).
  const verborgenSchaal =
    verborgenCode && veldBreedte !== null ? codeSchaal(verborgenCode, naast ?? veldBreedte) : 1;
  // Stap voor stap neemt in een tabblad de plek van de editor en de uitvoer
  // in, op de hoogte die die samen hadden.
  const stapper =
    stapt && editorMax !== undefined
      ? editorMax + rondDeEditor() + (onder ? opmaak.uitvoerOnder + 1 : 0)
      : undefined;
  // In een tabblad staat een grafiek vóór de tekst: het vak voor de uitvoer
  // is daar zo hoog als het scherm toelaat, en in Big-O viel de grafiek onder
  // de tabel met getallen buiten beeld.
  const grafieken = plots.map((b64, i) => (
    <img
      // biome-ignore lint/suspicious/noArrayIndexKey: twee grafieken kunnen hetzelfde plaatje zijn; alleen de volgorde houdt ze uit elkaar
      key={i}
      src={`data:image/png;base64,${b64}`}
      alt={`Plot ${i + 1}`}
      className={styles.plot}
    />
  ));
  const uitvoer = (
    <>
      {statusMsg && (
        <div
          className={clsx(styles.status, {
            [styles.statusError]: status === 'error',
            [styles.statusBusy]: busy,
          })}
        >
          {statusMsg}
        </div>
      )}
      {hasOutput && (
        <div className={styles.output}>
          {bomen.length > 0 && (
            <div className={styles.bomen}>
              <div className={styles.bomenBalk}>
                <button
                  type="button"
                  onClick={() => setToonBomen((v) => !v)}
                  className={clsx('button', toonBomen ? 'button--secondary' : 'button--primary')}
                >
                  {toonBomen
                    ? 'Verberg de tekening'
                    : `Teken ${bomen.length === 1 ? 'de boom' : `de ${bomen.length} bomen`}`}
                </button>
                <span className={styles.bomenUitleg}>
                  {bomen.length === 1 ? 'Eén boom gevonden.' : `${bomen.length} bomen gevonden.`}
                </span>
              </div>
              {toonBomen && (
                <div className={styles.bomenRij}>
                  {bomen.map(({ titel, boom }, i) => (
                    <ParseTree
                      // biome-ignore lint/suspicious/noArrayIndexKey: de bomen van één run zijn alleen op volgorde uit elkaar te houden
                      key={i}
                      boom={boom}
                      titel={titel ?? (bomen.length > 1 ? `boom ${i + 1}` : undefined)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
          {inTab && grafieken}
          {stdout && <pre className={styles.stdout}>{stdout}</pre>}
          {stderr && <pre className={clsx(styles.stdout, styles.stderr)}>{stderr}</pre>}
          {errorMsg && <pre className={clsx(styles.stdout, styles.error)}>{errorMsg}</pre>}
          {!inTab && grafieken}
        </div>
      )}
    </>
  );

  // De uitvoer, met de tip en het antwoord erbij als de opdracht die heeft.
  const metHulp = (inhoud: React.ReactNode) =>
    hulp ? (
      <>
        <HulpKeuze hulp={hulp} weergave={weergave} kies={setWeergave} />
        <div hidden={weergave !== 'uitvoer'}>{inhoud}</div>
        {hulp.tip && (
          <HulpVak soort="tip" open={weergave === 'tip'}>
            {hulp.tip}
          </HulpVak>
        )}
        {hulp.antwoord && (
          <HulpVak soort="antwoord" open={weergave === 'antwoord'}>
            {hulp.antwoord}
          </HulpVak>
        )}
      </>
    ) : (
      inhoud
    );

  return (
    <div
      ref={veldRef}
      className={clsx(
        styles.runner,
        inTab && styles.inTab,
        onder && styles.onder,
        stapper !== undefined && styles.staptInTab,
        heeftMelding && styles.metFout,
      )}
      style={
        {
          ...(naast === null ? {} : { '--code-breedte': `${naast}px` }),
          ...(schaal === 1 ? {} : { '--code-schaal': schaal }),
          ...(onder ? { '--uitvoer-hoogte': `${opmaak.uitvoerOnder}px` } : {}),
        } as React.CSSProperties
      }
    >
      {/* Bij een fout: de regel, de fout en links naar de uitleg, boven de
          code en de uitvoer. */}
      <FoutMelding fout={fout} uitleg={FOUT_UITLEG} vakRef={meldingRef} className={styles.fout} />
      <div className={styles.codeKolom}>
        <div className={styles.toolbar} ref={balkRef}>
          {verborgenCode ? (
            <button
              type="button"
              className={clsx('button button--sm button--secondary', styles.klaarKnop)}
              aria-expanded={toonKlaar}
              aria-controls={klaarId}
              title={`${toonKlaar ? 'Verberg' : 'Toon'} de code die al klaarstaat (${verborgenCode.split('\n').length} regels)`}
              onClick={() => setToonKlaar((v) => !v)}
            >
              {toonKlaar ? '▾' : '▸'} Klaargezette code
            </button>
          ) : (
            <span className={styles.label}>Python</span>
          )}
          <div className={styles.actions}>
            {/* Met een tip of antwoord open is de codekolom te smal voor nog een
                knop (279 tot 314 pixels): de werkbalk brak dan af. */}
            {editable && !hulpOpen && (
              <EditorHulp
                sneltoetsen={SNELTOETSEN_PYTHON}
                className={clsx('button button--sm button--secondary')}
              />
            )}
            {editable && (
              <button
                type="button"
                onClick={handleReset}
                disabled={busy}
                className={clsx('button button--sm button--secondary')}
              >
                ↺ Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleStap}
              disabled={busy}
              title="Loop regel voor regel door je code en zie wat elke variabele doet"
              className={clsx('button button--sm button--secondary')}
            >
              Stap voor stap
            </button>
            <button
              type="button"
              onClick={handleRun}
              disabled={busy}
              className={clsx('button button--sm button--primary')}
            >
              {busy ? '… bezig' : '▶ Voer uit'}
            </button>
          </div>
        </div>
        <div className={styles.codeVak} ref={codeVakRef}>
          <HighlightedEditor
            code={code}
            onChange={setCode}
            onKeyDown={handleKeyDown}
            fout={fout}
            readOnly={!editable}
            disabled={busy}
            minHeight={
              editorMax === undefined
                ? minEditor
                : Math.max(opmaak.editorMin, Math.min(minEditor, editorMax))
            }
            maxHeight={editorMax}
            // Naast de tip of het antwoord is de code smaller. Een regel die
            // dan niet past, schuift: afgebroken telde de kantlijn hem als
            // twee regels.
            afbreken={!hulpOpen}
          />
          {verborgenCode && toonKlaar && (
            <div
              className={styles.verborgen}
              id={klaarId}
              ref={verborgenRef}
              style={
                verborgenSchaal === 1
                  ? undefined
                  : ({ '--code-schaal': verborgenSchaal } as React.CSSProperties)
              }
            >
              <HighlightedEditor
                code={verborgenCode}
                onChange={() => undefined}
                readOnly
                disabled={false}
                minHeight={0}
                afbreken={false}
                ariaLabel="Code die al klaarstaat, alleen-lezen"
              />
            </div>
          )}
        </div>
      </div>
      {opname && (
        <Stapper
          code={opnameCode}
          opname={opname}
          onSluiten={() => {
            // Wat de opname printte, blijft staan (naStappen.ts).
            const na = naStappen(opname);
            setStdout(na.stdout);
            setErrorMsg(na.errorMsg);
            setFout(na.fout);
            setStatusMsg(na.statusMsg);
            setStatus(na.errorMsg ? 'error' : 'done');
            setOpname(null);
          }}
          hoogte={stapper}
        />
      )}
      {inTab ? (
        <div
          ref={kolomRef}
          className={styles.resultaat}
          style={
            onder
              ? { height: opmaak.uitvoerOnder }
              : editorMax === undefined
                ? undefined
                : {
                    maxHeight: editorMax + rondDeEditor() + balk + 2 * RAND,
                    // Niet hoger dan het maximum: met een melding boven het
                    // veld is dat lager dan de kolom eerder was.
                    minHeight:
                      Math.min(kolomMin, editorMax + rondDeEditor() + balk + 2 * RAND) || undefined,
                  }
          }
        >
          {metHulp(
            <>
              {uitvoer}
              {!statusMsg && !hasOutput && (
                // Het vak naast de code is er al voordat er iets gedraaid is: zo
                // verspringt het veld niet, en ziet de leerling waar hij moet kijken.
                <p className={styles.wacht}>
                  Klik op Voer uit. De uitvoer verschijnt hier.
                  {/* Wat nodig is om het veld te gebruiken, zegt het veld zelf. */}
                  <span className={styles.bewaart}>
                    Dit veld bewaart je code niet: kopieer wat je wilt houden.
                  </span>
                </p>
              )}
              {doel && <div className={styles.doel}>{doel}</div>}
            </>,
          )}
        </div>
      ) : (
        metHulp(
          <>
            {uitvoer}
            {doel && <div className={styles.doel}>{doel}</div>}
          </>,
        )
      )}
    </div>
  );
}
