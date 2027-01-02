import { useEffect, useId, useRef, useState } from 'react';
import { useLettergrootte } from './lettergrootte';
import { type Sneltoets, delen, isMac } from './sneltoetsen';
import styles from './styles.module.css';

export { useLettergrootte } from './lettergrootte';
export {
  SNELTOETSEN_MONACO,
  SNELTOETSEN_PYTHON,
  type Sneltoets,
  sneltoetsenCodeMirror,
} from './sneltoetsen';

// Een knop Aa in de balk van een editor. Hij opent een venster met A− en A+
// (voor elke editor tegelijk, onthouden in de browser) en de sneltoetsen van
// die editor. Eén knop, zodat de balk van een smal oefenveld op één regel
// blijft.

export interface EditorHulpProps {
  sneltoetsen: Sneltoets[];
  /** false: de editor heeft zijn eigen A− en A+ (robotica). */
  letters?: boolean;
  /** Klasse voor de knop, om hem in de balk van de editor te laten passen. */
  className?: string;
}

export default function EditorHulp({ sneltoetsen, letters = true, className }: EditorHulpProps) {
  const venster = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  const { schaal, kleiner, groter, kanKleiner, kanGroter } = useLettergrootte();
  // Pas na het laden: de HTML van de build weet niet op welke computer hij staat.
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac()), []);

  const titel = letters ? 'Letters en sneltoetsen' : 'Sneltoetsen';
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => venster.current?.showModal()}
        aria-haspopup="dialog"
        // De naam begint met wat er op de knop staat, zodat "klik op Aa" werkt
        // voor wie met zijn stem bedient.
        aria-label={letters ? `Aa, ${titel.toLowerCase()}` : titel}
        title={titel}
        data-editor-hulp=""
      >
        {letters ? 'Aa' : '?'}
      </button>
      <dialog
        ref={venster}
        className={`coderius-dialoog ${styles.venster}`}
        aria-labelledby={titelId}
      >
        <div className={styles.kop}>
          <h2 id={titelId} className="coderius-dialoog__titel">
            {titel}
          </h2>
          <button
            type="button"
            className="coderius-dialoog__knop"
            onClick={() => venster.current?.close()}
          >
            Sluiten
          </button>
        </div>
        {letters && (
          <div className={styles.letters}>
            <span>Letters in de editor</span>
            <button
              type="button"
              className="coderius-dialoog__knop"
              onClick={kleiner}
              disabled={!kanKleiner}
              aria-label="Kleinere letters"
            >
              A−
            </button>
            <output aria-live="polite" className={styles.maat}>
              {Math.round(schaal * 100)}%
            </output>
            <button
              type="button"
              className="coderius-dialoog__knop"
              onClick={groter}
              disabled={!kanGroter}
              aria-label="Grotere letters"
            >
              A+
            </button>
          </div>
        )}
        {letters && (
          <p className={styles.uitleg}>Dit geldt voor elke editor, en deze browser onthoudt het.</p>
        )}
        <table className={styles.tabel}>
          <caption className="coderius-alleen-lezer">Sneltoetsen</caption>
          <tbody>
            {sneltoetsen.map((s) => (
              <tr key={s.wat}>
                <th scope="row">
                  {(mac && s.mac ? s.mac : s.toetsen).map((combinatie, i) => (
                    <span key={combinatie} className={styles.combinatie}>
                      {i > 0 && <span className={styles.tussen}>{s.na ? ', dan ' : ' of '}</span>}
                      {delen(combinatie, mac).map((toets, j) => (
                        <span key={toets}>
                          {j > 0 && '+'}
                          <kbd>{toets}</kbd>
                        </span>
                      ))}
                    </span>
                  ))}
                </th>
                <td>{s.wat}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </dialog>
    </>
  );
}
