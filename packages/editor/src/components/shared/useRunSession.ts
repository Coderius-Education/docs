import type { Fout } from '@coderius/shared/components/FoutMelding';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRunner } from '../../runners/registry';
import type {
  OutputEvent,
  RunSessionApi,
  Runner,
  RunnerId,
  RunnerState,
} from '../../runners/types';

// Eén run-sessie: bezit de runner-lifecycle (lazy laden + init), de
// console-events en runner-specifieke sessiedata (zoals het preview-document
// van de web-runner).
export function useRunSession(runnerId: RunnerId): RunSessionApi {
  const [runner, setRunner] = useState<Runner | null>(null);
  const [runnerState, setRunnerState] = useState<RunnerState>('uninitialized');
  const [stateDetail, setStateDetail] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  // Een bestand draait naast het programma (runFile): de knop van dat bestand
  // zegt Bezig…, en Stop stopt het.
  const [naastRunning, setNaastRunning] = useState(false);
  const [events, setEvents] = useState<OutputEvent[]>([]);
  const [data, setDataState] = useState<Record<string, unknown>>({});
  const [fout, setFout] = useState<Fout | null>(null);
  // Van wie de melding is: de app (run) of een script ernaast (runFile).
  const foutVanRef = useRef<'run' | 'runFile' | null>(null);

  const runnerRef = useRef<Runner | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Een bestand dat naast het programma draait (runFile).
  const naastRef = useRef<AbortController | null>(null);
  const disposedRef = useRef(false);
  // Telt de projecten: reset() hoogt hem op. Een run die bij een vorig
  // project begon, mag in dit project niets meer neerzetten.
  const sessieRef = useRef(0);

  useEffect(() => {
    disposedRef.current = false;
    let cancelled = false;

    // De data van de vorige runner zegt niets over deze.
    setDataState({});
    createRunner(runnerId)
      .then((r) => {
        if (cancelled) {
          r.dispose();
          return;
        }
        runnerRef.current = r;
        setRunner(r);
      })
      .catch((err) => {
        setRunnerState('error');
        setStateDetail(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      disposedRef.current = true;
      abortRef.current?.abort();
      naastRef.current?.abort();
      runnerRef.current?.dispose();
      runnerRef.current = null;
    };
  }, [runnerId]);

  const emit = useCallback((ev: OutputEvent) => {
    if (disposedRef.current) return;
    setEvents((prev) => (ev.kind === 'clear' ? [] : [...prev, ev]));
  }, []);

  const setData = useCallback((key: string, value: unknown) => {
    if (disposedRef.current) return;
    setDataState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const onState = useCallback((state: RunnerState, detail?: string) => {
    if (disposedRef.current) return;
    setRunnerState(state);
    setStateDetail(detail ?? null);
  }, []);

  const start = useCallback(
    async (
      soort: 'run' | 'runFile',
      files: Record<string, string>,
      entry: string,
      options?: { setup?: string; mappen?: readonly string[] },
    ) => {
      const r = runnerRef.current;
      if (!r || disposedRef.current) return;
      if (soort === 'runFile' && !r.runFile) return;

      // Een lopende run eerst afbreken (relevant voor autoRun/live preview).
      // Een bestand naast het programma breekt niets af: de app blijft lopen.
      const abort = new AbortController();
      if (soort === 'run') {
        abortRef.current?.abort();
        abortRef.current = abort;
      } else {
        naastRef.current = abort;
      }
      // Wisselt de leerling van project terwijl deze run nog laadt of loopt,
      // dan is wat hij daarna meldt van het vorige project: de uitvoer en de
      // endpoints van project A stonden anders naast de code van project B.
      const sessie = sessieRef.current;
      const vanNu = () => sessie === sessieRef.current;
      const emitRun = (ev: OutputEvent) => {
        if (vanNu()) emit(ev);
      };
      const setDataRun = (key: string, value: unknown) => {
        if (vanNu()) setData(key, value);
      };
      // Een nieuwe run begint zonder melding: "Fout op regel 7" stond anders
      // boven code waarin die fout al weg was. Een script naast het programma
      // (runFile) haalt alleen de melding van een vorig script weg; die van de
      // app blijft staan.
      if (soort === 'run' || foutVanRef.current === 'runFile') {
        setFout(null);
        foutVanRef.current = null;
      }
      const meldFoutRun = (f: Fout | null) => {
        if (!vanNu() || disposedRef.current) return;
        // Een run die al vervangen is (de leerling drukte opnieuw op
        // Uitvoeren terwijl hij nog liep), zet geen melding boven de nieuwe.
        if (soort === 'run' && abortRef.current !== abort) return;
        // Net zo voor een script naast de app dat al vervangen is.
        if (soort === 'runFile' && naastRef.current !== abort) return;
        // Een script dat zonder fout stopt (sys.exit(), Stop), haalt de
        // melding van de app niet weg: die fout zit nog in de app.
        if (soort === 'runFile' && !f && foutVanRef.current === 'run') return;
        foutVanRef.current = f ? soort : null;
        // Dezelfde fout nog eens (een spel dat elke frame omvalt) zet niets
        // opnieuw neer: anders rendert de editor op het tempo van het spel.
        setFout((nu) =>
          nu && f && nu.tekst === f.tekst && nu.regel === f.regel && nu.bestand === f.bestand
            ? nu
            : f,
        );
      };

      try {
        await r.init(onState);
      } catch (err) {
        // Een run die intussen is afgebroken (autoRun: de gebruiker typte
        // door) zwijgt, anders komt zijn fout in de console van de opvolger.
        if (abort.signal.aborted || disposedRef.current) return;
        // Zonder melding doet Run "niets" als de runner niet start (bijv.
        // Pyodide niet te laden, geen WebSerial); de fout hoort in de console.
        emitRun({
          kind: 'stderr',
          text: `Runner kon niet starten: ${err instanceof Error ? err.message : String(err)}\n`,
        });
        return;
      }
      if (abort.signal.aborted || disposedRef.current) return;

      setRunning(true);
      if (soort === 'runFile') setNaastRunning(true);
      setRunnerState('running');
      try {
        const ctx = {
          files,
          entry,
          setup: options?.setup,
          mappen: options?.mappen,
          emit: emitRun,
          setData: setDataRun,
          meldFout: meldFoutRun,
          signal: abort.signal,
        };
        await (soort === 'run' ? r.run(ctx) : r.runFile?.(ctx));
      } catch (err) {
        emitRun({
          kind: 'stderr',
          text: `${err instanceof Error ? err.message : String(err)}\n`,
        });
      } finally {
        if (!disposedRef.current && (abortRef.current === abort || naastRef.current === abort)) {
          setRunning(false);
          setRunnerState('ready');
          if (naastRef.current === abort) setNaastRunning(false);
        }
      }
    },
    [emit, setData, onState],
  );

  const run = useCallback(
    (
      files: Record<string, string>,
      entry: string,
      options?: { setup?: string; mappen?: readonly string[] },
    ) => start('run', files, entry, options),
    [start],
  );

  const runFile = useCallback(
    (files: Record<string, string>, bestand: string, options?: { mappen?: readonly string[] }) =>
      start('runFile', files, bestand, options),
    [start],
  );

  const stop = useCallback(async () => {
    abortRef.current?.abort();
    naastRef.current?.abort();
    await runnerRef.current?.stop?.();
  }, []);

  const clear = useCallback(() => {
    setEvents([]);
  }, []);

  // Een ander project: ook wat de runner voor zijn paneel bewaarde, is van
  // het vorige. Zonder dit toonde het paneel API van FastAPI de endpoints van
  // project A naast de code van project B, tot de leerling op Uitvoeren drukte.
  const reset = useCallback(() => {
    sessieRef.current++;
    // Een run die nog loopt, is van het vorige project: hij krijgt het sein
    // om te stoppen, en de knop Uitvoeren is weer vrij.
    abortRef.current?.abort();
    abortRef.current = null;
    naastRef.current?.abort();
    naastRef.current = null;
    // Wat de runner van het vorige project nog laat draaien (de app van
    // FastAPI), stopt: een script in dit project kreeg anders antwoord van
    // de app van het vorige.
    runnerRef.current?.reset?.();
    setRunning(false);
    setNaastRunning(false);
    setRunnerState((nu) => (nu === 'running' ? 'ready' : nu));
    setEvents([]);
    setDataState({});
    setFout(null);
    foutVanRef.current = null;
  }, []);

  return {
    runner,
    runnerState,
    stateDetail,
    running,
    naastRunning,
    events,
    data,
    fout,
    run,
    runFile,
    stop,
    clear,
    reset,
  };
}
