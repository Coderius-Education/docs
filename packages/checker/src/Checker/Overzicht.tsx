import { type Overzicht as OverzichtGegevens, grootte, samenvatting } from '../overzicht';
import type { CheckerConfig } from '../types';
import styles from './Overzicht.module.css';

interface OverzichtProps {
  overzicht: OverzichtGegevens;
  config: CheckerConfig;
  /** Opent een bestand in de codeweergave. Weglaten = de namen zijn geen knop. */
  onOpen?: (pad: string) => void;
}

const getal = (n: number | null) => (n === null ? '–' : n.toLocaleString('nl-NL'));

/**
 * Het projectoverzicht (overzicht.ts): een zin, per soort een rij, en de
 * lijst van alle bestanden in een uitklapblok. Staat op de plek van de
 * tellers per bestandssoort als de config `overzicht` heeft.
 */
export function Overzicht({ overzicht, config, onOpen }: OverzichtProps) {
  const labels = new Map(config.fileKinds.map((k) => [k.id, k.label]));
  const leesbaar = new Set(config.textKinds);
  return (
    <section className={styles.section}>
      <h2>Projectoverzicht</h2>
      <p className={styles.zin}>{samenvatting(overzicht)}</p>
      {overzicht.soorten.length > 0 && (
        <table className={styles.tabel}>
          <thead>
            <tr>
              <th scope="col">Soort</th>
              <th scope="col" className={styles.getal}>
                Bestanden
              </th>
              <th scope="col" className={styles.getal}>
                Regels
              </th>
              <th scope="col" className={styles.getal}>
                Commentaar
              </th>
            </tr>
          </thead>
          <tbody>
            {overzicht.soorten.map((s) => (
              <tr key={s.id} className={s.code ? styles.taal : undefined}>
                <th scope="row">{s.label}</th>
                <td className={styles.getal}>{getal(s.bestanden)}</td>
                <td className={styles.getal}>{getal(s.regels)}</td>
                <td className={styles.getal}>{getal(s.commentaar)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={styles.uitleg}>
        Regels zijn regels met code of tekst; lege regels tellen niet. Commentaar zijn de regels met
        alleen commentaar.
        {overzicht.nietEigen > 0 &&
          ` ${overzicht.nietEigen === 1 ? 'Eén bestand telt' : `${overzicht.nietEigen} bestanden tellen`} niet mee: een bibliotheek, of wat een programma zelf aanmaakte.`}
      </p>
      <details className={styles.alles}>
        <summary>Alle bestanden ({overzicht.bestanden.length})</summary>
        <table className={styles.tabel}>
          <thead>
            <tr>
              <th scope="col">Bestand</th>
              <th scope="col">Soort</th>
              <th scope="col" className={styles.getal}>
                Regels
              </th>
              <th scope="col" className={styles.getal}>
                Grootte
              </th>
            </tr>
          </thead>
          <tbody>
            {overzicht.bestanden.map((b) => (
              <tr key={b.pad} className={b.nietEigen ? styles.nietEigen : undefined}>
                <th scope="row" className={styles.pad}>
                  {onOpen && b.regels !== null && leesbaar.has(b.soort) ? (
                    <button
                      type="button"
                      className={styles.open}
                      onClick={() => onOpen(b.pad)}
                      title="Bekijk dit bestand"
                    >
                      {b.pad}
                    </button>
                  ) : (
                    b.pad
                  )}
                </th>
                <td>
                  {labels.get(b.soort) ?? b.soort}
                  {b.nietEigen && b.soort !== 'gebouwd' ? ' (telt niet)' : ''}
                </td>
                <td className={styles.getal}>{getal(b.regels)}</td>
                <td className={styles.getal}>{grootte(b.bytes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
