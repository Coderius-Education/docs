import { useEffect, useRef, useState } from 'react';
import styles from './SpelConsole.module.css';

/**
 * De console onder een spel: wat het programma print, en zijn foutmeldingen
 * in het kort (zie foutmelding.js). De lessen (PygbagRunner) en de losse
 * speeltuin gebruiken dezelfde; het vak eromheen (`className`) is van de
 * aanroeper, want de maten verschillen.
 *
 * @param {{ inhoud: ReturnType<typeof import('./foutmelding').kortConsole>, className?: string }} props
 */
export default function SpelConsole({ inhoud, className }) {
  const vak = useRef(/** @type {HTMLDivElement | null} */ (null));
  // De hele melding, voor wie hem wil zien. Een nieuwe run begint weer kort.
  const [heel, setHeel] = useState(false);
  const leeg = inhoud.regels.length === 0;
  // Een nieuwe run: wat er stond, is niet meer het begin van wat er staat.
  // Leeg is niet genoeg: speelt de oplossing, dan begint de console met de
  // regel die dat zegt.
  const vorige = useRef(inhoud.heel);
  useEffect(() => {
    const was = vorige.current;
    vorige.current = inhoud.heel;
    const nu = inhoud.heel;
    const gaatVerder =
      nu.length >= was.length &&
      was.every((regel, i) => regel.isError === nu[i].isError && nu[i].text.startsWith(regel.text));
    if (!gaatVerder || nu.length === 0) setHeel(false);
  }, [inhoud.heel]);

  const regels = heel ? inhoud.heel : inhoud.regels;
  // Nieuwe uitvoer onderaan in beeld; bij een fout het begin van de melding:
  // daar staat de regel van de leerling.
  // biome-ignore lint/correctness/useExhaustiveDependencies: nieuwe regels en de andere weergave verschuiven de inhoud; het effect leest alleen de ref
  useEffect(() => {
    const el = vak.current;
    if (!el) return;
    /** @type {NodeListOf<HTMLElement>} */
    const fouten = el.querySelectorAll('[data-fout]');
    const laatste = fouten[fouten.length - 1];
    el.scrollTop =
      inhoud.fout && laatste ? Math.max(0, laatste.offsetTop - el.offsetTop - 4) : el.scrollHeight;
  }, [regels, inhoud.fout]);

  return (
    <div
      ref={vak}
      className={className}
      data-console-fout={inhoud.fout ? '' : undefined}
      data-console-leeg={leeg ? '' : undefined}
    >
      {inhoud.ingekort && (
        <button type="button" className={styles.knop} onClick={() => setHeel((was) => !was)}>
          {heel ? 'Korte melding' : 'Hele melding'}
        </button>
      )}
      {leeg ? (
        <span className={styles.leeg}>Console - output van print() verschijnt hier</span>
      ) : (
        regels.map((regel, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: de regels komen er alleen onderaan bij
            key={i}
            className={regel.isError ? styles.fout : undefined}
            data-fout={regel.isError ? '' : undefined}
          >
            {regel.text}
          </span>
        ))
      )}
    </div>
  );
}
