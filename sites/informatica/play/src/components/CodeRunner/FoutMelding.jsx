import Link from '@docusaurus/Link';
import React, { useEffect, useRef } from 'react';
import styles from './FoutMelding.module.css';
import { LEZEN, PAGINA, UITLEG, VEELGEMAAKT } from './foutuitleg';

/**
 * De melding boven een veld als het programma een fout gaf: in welke regel,
 * welke fout, en waar je leest wat hij betekent. Hij is er alleen bij een
 * fout. De hele melding staat in de console (SpelConsole); die vindt een
 * leerling die niet weet dat hij daar moet kijken niet, en uit een traceback
 * haalt een beginner niet vanzelf de regel en de soort.
 *
 * De links openen in een nieuw tabblad: het spel en de les blijven staan.
 *
 * @param {{ fout: ReturnType<typeof import('./foutmelding').samenvatting>, vakRef?: React.Ref<HTMLDivElement>, className?: string }} props
 */
export default function FoutMelding({ fout, vakRef, className }) {
  const eigen = useRef(null);
  const tekst = fout?.tekst;
  // Een nieuwe fout komt in beeld. Op een telefoon staat het spel onder de
  // code en vult het het scherm: de melding stond dan erboven, buiten beeld.
  // Staat hij al in beeld, dan schuift er niets.
  // biome-ignore lint/correctness/useExhaustiveDependencies: bij een andere fout opnieuw; het effect leest alleen de ref
  useEffect(() => {
    if (tekst) eigen.current?.scrollIntoView?.({ block: 'nearest' });
  }, [tekst, fout?.regel]);

  if (!fout) return null;
  const uitleg = fout.soort ? UITLEG[fout.soort] : undefined;
  return (
    <div
      ref={(el) => {
        eigen.current = el;
        if (typeof vakRef === 'function') vakRef(el);
        else if (vakRef) vakRef.current = el;
      }}
      className={`${styles.melding}${className ? ` ${className}` : ''}`}
      role="alert"
      data-play-fout=""
    >
      <p className={styles.kop}>
        <span aria-hidden="true">&#x26A0; </span>
        {fout.regel ? `Fout in regel ${fout.regel}: ` : 'Er ging iets mis: '}
        <code>{fout.tekst}</code>
      </p>
      <p className={styles.links}>
        {uitleg ? (
          <Link to={`${PAGINA}#${uitleg}`} target="_blank" rel="noopener noreferrer">
            Wat betekent {fout.soort}?
          </Link>
        ) : (
          <Link to={VEELGEMAAKT} target="_blank" rel="noopener noreferrer">
            Fouten die vaak voorkomen
          </Link>
        )}
        <Link to={`${PAGINA}#${LEZEN}`} target="_blank" rel="noopener noreferrer">
          Zo lees je een foutmelding
        </Link>
      </p>
    </div>
  );
}
