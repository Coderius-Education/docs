import Link from '@docusaurus/Link';
import type React from 'react';
import { useEffect, useRef } from 'react';
import styles from './styles.module.css';

/** Waar een foutmelding op neerkomt. */
export interface Fout {
  /** De fout zelf, zoals Python hem geeft: de laatste regel van de traceback. */
  tekst: string;
  /** De soort (`NameError`), of null als de regel er geen noemt. */
  soort: string | null;
  /** De regel in de code van de leerling, of null als die er niet bij staat. */
  regel: number | null;
  /**
   * Het bestand waar die regel in staat, voor een veld met meer bestanden
   * (het oefenveld van web: index.html en script.js). Is alleen het bestand
   * bekend, dan zegt de melding "Fout in script.js".
   */
  bestand?: string | null;
}

/**
 * Waar de uitleg van een cursus staat: adressen op de eigen site, of het hele
 * adres van een pagina in een andere cursus (algoritmes linkt naar de pagina
 * Hulp van python).
 */
export interface FoutUitleg {
  /** Per soort fout het adres van zijn uitleg, met anker (`/hulp#nameerror`). */
  soorten: Record<string, string>;
  /** Hoe je een foutmelding leest, of zelf een fout opspoort. */
  lezen: { to: string; label: string };
  /** Voor een soort zonder eigen uitleg: de fouten die vaak voorkomen. */
  anders: { to: string; label: string };
}

/**
 * De melding boven een oefenveld als het programma een fout gaf: in welke
 * regel, welke fout, en waar je leest wat hij betekent. Hij is er alleen bij
 * een fout. De opdrachtgever vroeg erom voor de speeltuin van play (de
 * console vindt een leerling die niet weet dat hij daar moet kijken niet, en
 * uit een traceback haalt een beginner niet vanzelf de regel en de soort) en
 * daarna voor het oefenveld van de python-cursus.
 *
 * De links openen in een nieuw tabblad: de les en de uitvoer blijven staan.
 * Ze staan niet in de HTML van de build (de melding is er pas bij een fout),
 * dus de linkcontrole ziet ze niet: elke cursus legt zijn lijst in een test
 * naast de pagina waar hij naar wijst.
 */
export default function FoutMelding({
  fout,
  uitleg,
  vakRef,
  className,
}: {
  fout: Fout | null | undefined;
  uitleg: FoutUitleg;
  /** Het element van de melding, voor een veld dat zijn hoogte meet. */
  vakRef?: React.Ref<HTMLDivElement>;
  className?: string;
}) {
  const eigen = useRef<HTMLDivElement | null>(null);
  const tekst = fout?.tekst;
  const regel = fout?.regel;
  const bestand = fout?.bestand;
  // Een nieuwe fout komt in beeld. Op een telefoon staat de uitvoer of het
  // spel onder de code en vult die het scherm: de melding stond dan erboven,
  // buiten beeld. Staat hij al in beeld, dan schuift er niets.
  // biome-ignore lint/correctness/useExhaustiveDependencies: bij een andere fout opnieuw; het effect leest alleen de ref
  useEffect(() => {
    if (tekst) eigen.current?.scrollIntoView?.({ block: 'nearest' });
  }, [tekst, regel, bestand]);

  if (!fout) return null;
  // Alleen een soort die de cursus zelf in zijn lijst zette. In web is de
  // soort de naam van wat de pagina van de leerling gooide: bij een naam als
  // "constructor" gaf de lijst anders een functie terug in plaats van een adres.
  const vanSoort =
    fout.soort && Object.prototype.hasOwnProperty.call(uitleg.soorten, fout.soort)
      ? uitleg.soorten[fout.soort]
      : undefined;
  return (
    <div
      ref={(el) => {
        eigen.current = el;
        if (typeof vakRef === 'function') vakRef(el);
        else if (vakRef) (vakRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      }}
      className={`${styles.melding}${className ? ` ${className}` : ''}`}
      role="alert"
      data-fout-melding=""
    >
      <p className={styles.kop}>
        <span aria-hidden="true">&#x26A0; </span>
        {fout.regel
          ? `Fout op regel ${fout.regel}${fout.bestand ? ` van ${fout.bestand}` : ''}: `
          : fout.bestand
            ? `Fout in ${fout.bestand}: `
            : 'Er ging iets mis: '}
        <code>{fout.tekst}</code>
      </p>
      <p className={styles.links}>
        {vanSoort ? (
          <Link to={vanSoort} target="_blank" rel="noopener noreferrer">
            Wat betekent {fout.soort}?
          </Link>
        ) : (
          <Link to={uitleg.anders.to} target="_blank" rel="noopener noreferrer">
            {uitleg.anders.label}
          </Link>
        )}
        <Link to={uitleg.lezen.to} target="_blank" rel="noopener noreferrer">
          {uitleg.lezen.label}
        </Link>
      </p>
    </div>
  );
}
