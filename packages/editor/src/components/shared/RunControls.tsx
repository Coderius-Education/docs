import { Play, Square, TerminalSquare } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RunSessionApi } from '../../runners/types';
import styles from './styles.module.css';

export interface RunControlsProps {
  session: RunSessionApi;
  onRun: () => void;
  onReset?: () => void;
  // Toont de sneltoets op de knop, zodat leerlingen hem leren zonder de
  // tooltip te hoeven vinden.
  sneltoets?: string;
  // Een tweede bestand dat naast het programma kan draaien (Runner.runFile):
  // bij FastAPI een script als tweede bezoeker van de app.
  // `bestand` is null als er geen ander .py-bestand open staat: de knop
  // staat er dan wel (de balk verspringt anders bij elke wissel van tabblad),
  // maar zegt wat je moet openen. `bezig`: het script draait nu.
  naast?: { bestand: string | null; onRun: () => void; bezig: boolean };
}

export default function RunControls({
  session,
  onRun,
  onReset,
  sneltoets,
  naast,
}: RunControlsProps): ReactNode {
  const { runner, runnerState, stateDetail, running } = session;
  const busy = runnerState === 'loading' || running;

  return (
    <div className={styles.runControls}>
      <button
        type="button"
        className={`${styles.button} ${styles.buttonRun}`}
        onClick={onRun}
        disabled={busy}
        title="Uitvoeren (Ctrl+Enter)"
      >
        <Play aria-hidden="true" size={15} fill="currentColor" strokeWidth={1.5} />
        {running && !naast?.bezig ? 'Bezig…' : 'Uitvoeren'}
        {sneltoets && <kbd className={styles.sneltoets}>{sneltoets}</kbd>}
      </button>
      {naast && (
        <button
          type="button"
          className={`${styles.button} ${styles.buttonNaast}`}
          onClick={naast.onRun}
          disabled={busy || naast.bestand === null}
          title={
            naast.bestand
              ? `Draait ${naast.bestand} naast je app, zoals in een tweede terminal`
              : 'Open een ander .py-bestand dan het startbestand om het naast je app te draaien'
          }
        >
          <TerminalSquare aria-hidden="true" size={15} strokeWidth={2} />
          {naast.bezig
            ? 'Bezig…'
            : naast.bestand
              ? `Draai ${naast.bestand.split('/').pop()}`
              : 'Draai een script'}
        </button>
      )}
      {((runner?.capabilities.stop && running) || naast?.bezig) && (
        <button
          type="button"
          className={`${styles.button} ${styles.buttonStop}`}
          onClick={() => session.stop()}
        >
          <Square aria-hidden="true" size={13} fill="currentColor" strokeWidth={1.5} />
          Stop
        </button>
      )}
      {onReset && (
        <button type="button" className={styles.button} onClick={onReset} disabled={running}>
          Reset
        </button>
      )}
      {runner?.ControlsComponent && <runner.ControlsComponent session={session} />}
      <output className={styles.status}>
        {runnerState === 'loading' && (stateDetail ?? 'Laden…')}
        {runnerState === 'error' && (
          <span className={styles.statusError}>{stateDetail ?? 'Er ging iets mis.'}</span>
        )}
      </output>
    </div>
  );
}
