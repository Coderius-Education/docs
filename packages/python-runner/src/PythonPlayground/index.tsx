import EditorHulp, { SNELTOETSEN_PYTHON } from '@coderius/shared/components/EditorHulp';
import FoutMelding, { type Fout, type FoutUitleg } from '@coderius/shared/components/FoutMelding';
import MijnProgrammas from '@coderius/shared/components/MijnProgrammas';
import { useOpslag } from '@coderius/shared/oefenveld/useOpslag';
import { type Programmas, maakProgrammas } from '@coderius/shared/programmas';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Code, opslagVoor } from '../CodeExercise/opslag';
import { HighlightedEditor } from '../HighlightedEditor';
import {
  type Opname,
  type PyodideInterface,
  getPyodide,
  haalTekening,
  runPython,
  tracePython,
} from '../PyodideProvider';
import Stapper from '../Stapper';
import Tekening from '../Tekening';
import type { Tekening as TekeningData } from '../Tekening/tekening';
const DEFAULT_CODE = `# Schrijf hier je Python code
print("Hallo, wereld!")

for i in range(5):
    print(f"Getal: {i}")
`;
import styles from './styles.module.css';

// Blijft hiervandaan te importeren; de component zelf woont een map hoger.
export { HighlightedEditor };

const START: Code = { code: DEFAULT_CODE };
const programmasPerSite = new Map<string, Programmas<Code>>();
function programmasVoor(site: string): Programmas<Code> {
  let p = programmasPerSite.get(site);
  if (!p) {
    p = maakProgrammas<Code>({ site, naam: 'playground-programmas', delen: ['code'] });
    programmasPerSite.set(site, p);
  }
  return p;
}

export interface PythonPlaygroundProps {
  /**
   * Het registry-id van de cursus. Dan bewaart de speeltuin de code in deze
   * browser (zoals een oefenveld, in dezelfde database) en heeft hij Mijn
   * programma's (issue 269). Zonder `site` bewaart hij niets.
   */
  site?: string;
  /**
   * Waar de cursus zijn foutmeldingen uitlegt. Daarmee staat er bij een fout
   * een melding boven de speeltuin, met links naar die uitleg.
   */
  foutUitleg?: FoutUitleg;
}

export default function PythonPlayground({
  site,
  foutUitleg,
}: PythonPlaygroundProps = {}): React.JSX.Element {
  const [code, setCode] = useState(DEFAULT_CODE);
  const veldRef = useRef<HTMLDivElement>(null);
  const huidig = useMemo<Code>(() => ({ code }), [code]);
  const bewaard = useOpslag<Code>({
    opslag: site ? opslagVoor(site) : null,
    start: START,
    huidig,
    containerRef: veldRef,
    onHerstel: (werk) => setCode(werk.code),
  });
  const nietBewaard =
    bewaard.stand === 'vol'
      ? 'Niet bewaard: de opslag van je browser is vol. Download je programma als je het wilt houden.'
      : bewaard.stand === 'geweigerd'
        ? 'Niet bewaard: deze browser slaat hier niets op (privévenster?). Download je programma als je het wilt houden.'
        : null;
  const [output, setOutput] = useState('');
  // Waar de fout van de laatste run op neerkomt, voor de melding bovenaan.
  const [fout, setFout] = useState<Fout | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [opname, setOpname] = useState<Opname | null>(null);
  const [tekening, setTekening] = useState<TekeningData | null>(null);
  // De code van het moment van opnemen: de leerling mag intussen doortypen, en
  // dan zouden de regelnummers uit de opname naar de verkeerde regels wijzen.
  const [opnameCode, setOpnameCode] = useState('');
  const pyodideRef = useRef<PyodideInterface | null>(null);

  useEffect(() => {
    let cancelled = false;
    getPyodide()
      .then((pyodide) => {
        if (!cancelled) {
          pyodideRef.current = pyodide;
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setOutput(`Fout bij het laden van Python: ${err}`);
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Laadde Python niet (geen netwerk, een CDN dat de school blokkeert), dan
  // probeert een klik op Uitvoeren of Stap voor stap het opnieuw. Eerst stond
  // de knop aan maar deed hij niets, onder een foutmelding die bleef staan.
  const zorgVoorPyodide = useCallback(async (): Promise<PyodideInterface | null> => {
    if (pyodideRef.current) return pyodideRef.current;
    setIsLoading(true);
    setOutput('');
    try {
      pyodideRef.current = await getPyodide();
      return pyodideRef.current;
    } catch (err) {
      setOutput(`Fout bij het laden van Python: ${err}`);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const execCode = useCallback(async () => {
    if (isRunning) return;
    const pyodide = await zorgVoorPyodide();
    if (!pyodide) return;
    setIsRunning(true);
    setOutput('');
    setFout(null);
    setOpname(null);
    setTekening(null);
    try {
      const result = await runPython(pyodide, code, { turtle: true, onFout: setFout });
      setOutput(result);
      setTekening(haalTekening(pyodide));
    } catch (err) {
      setOutput(`Fout:\n${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsRunning(false);
    }
  }, [code, isRunning, zorgVoorPyodide]);

  const stapCode = useCallback(async () => {
    if (isRunning) return;
    const pyodide = await zorgVoorPyodide();
    if (!pyodide) return;
    setIsRunning(true);
    setOutput('');
    setFout(null);
    setTekening(null);
    try {
      setOpnameCode(code);
      setOpname(await tracePython(pyodide, code, undefined, { turtle: true }));
    } catch (err) {
      setOutput(`Fout:\n${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsRunning(false);
    }
  }, [code, isRunning, zorgVoorPyodide]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Tab, Shift+Tab en Enter regelt HighlightedEditor zelf; hier alleen Ctrl+Enter.
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        execCode();
      }
    },
    [execCode],
  );

  return (
    <div ref={veldRef} className={styles.playground} data-zaad={bewaard.zaad || undefined}>
      {/* Bij een fout: de regel, de fout en links naar de uitleg van de cursus. */}
      {foutUitleg && <FoutMelding fout={fout} uitleg={foutUitleg} />}
      <div className={styles.editorSection}>
        <div className={styles.toolbar}>
          <span className={styles.label}>Python Code</span>
          <div className={styles.knoppen}>
            <EditorHulp sneltoetsen={SNELTOETSEN_PYTHON} className={styles.clearButton} />
            {site && (
              <MijnProgrammas<Code>
                programmas={programmasVoor(site)}
                huidig={huidig}
                codeVan={(w) => w.code}
                werkVanCode={(c) => ({ code: c })}
                isStart={code === DEFAULT_CODE}
                onOpen={(w) => {
                  setCode(w.code);
                  setOutput('');
                  setFout(null);
                  setOpname(null);
                  setTekening(null);
                }}
                className={styles.clearButton}
              />
            )}
            <button
              type="button"
              className={styles.clearButton}
              onClick={stapCode}
              disabled={isLoading || isRunning}
              title="Loop regel voor regel door je code en zie wat elke variabele doet"
            >
              Stap voor stap
            </button>
            <button
              type="button"
              className={styles.runButton}
              onClick={execCode}
              disabled={isLoading || isRunning}
            >
              {isLoading ? 'Python laden...' : isRunning ? 'Bezig...' : '▶ Uitvoeren'}
            </button>
          </div>
        </div>
        <HighlightedEditor
          code={code}
          onChange={setCode}
          onKeyDown={handleKeyDown}
          fout={fout}
          disabled={isLoading}
          readOnly={!bewaard.geladen}
        />
        {nietBewaard ? (
          <div className={styles.hint} role="alert">
            {nietBewaard}
          </div>
        ) : (
          <div className={styles.hint}>
            Tip: Ctrl+Enter om uit te voeren, Tab voor inspringen
            {site && '. Je code blijft bewaard in deze browser.'}
          </div>
        )}
      </div>
      {opname && <Stapper code={opnameCode} opname={opname} onSluiten={() => setOpname(null)} />}
      {tekening && <Tekening tekening={tekening} />}
      <div className={styles.outputSection}>
        <div className={styles.toolbar}>
          <span className={styles.label}>Output</span>
          <button
            type="button"
            className={styles.clearButton}
            onClick={() => {
              setOutput('');
              setFout(null);
            }}
          >
            Wissen
          </button>
        </div>
        <pre className={styles.output}>
          {isLoading
            ? 'Python wordt geladen (dit kan een paar seconden duren)...'
            : output || 'Klik op "Uitvoeren" om je code te draaien.'}
        </pre>
      </div>
    </div>
  );
}
