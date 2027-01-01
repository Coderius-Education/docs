import Link from '@docusaurus/Link';
import type { ReactElement } from 'react';
import { totEnMet } from './soorten';
import styles from './styles.module.css';

// De tabel met wat een endpoint kan teruggeven (zie soorten.ts). In een les
// toont hij de soorten tot en met die les, en de laatste is de nieuwe:
// `<Antwoorden tot="template" />`. Zonder `tot` staan ze er allemaal, met een
// link naar de les die de soort uitlegt (Endpoints op een rij, de cheatsheet).
//
// Welke rij nieuw is, staat er als woord bij: een kleur alleen is er op papier
// en voor een schermlezer niet.
//
// De link naar de les staat onder de code, niet in een vierde kolom. Met vier
// kolommen bleef er naast de code 130 pixels per kolom over, en was elke rij
// vier of vijf regels hoog: het overzicht was 554 pixels, en in een item van
// de cheatsheet 670.
const KOLOMMEN = ['Je schrijft', 'De browser krijgt', 'Kies dit voor'];

// Op een telefoon staan de drie cellen van een rij onder elkaar (zie de
// opmaak): de kop van de kolom staat dan als `data-kop` vóór de cel.
export default function Antwoorden({ tot }: { tot?: string }): ReactElement {
  const soorten = totEnMet(tot);
  const metLes = tot === undefined;
  return (
    <table className={styles.antwoorden} aria-label="Soorten antwoord van een endpoint">
      <thead>
        <tr>
          {KOLOMMEN.map((kop) => (
            <th key={kop} scope="col">
              {kop}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {soorten.map((soort, plek) => {
          const nieuw = !metLes && soorten.length > 1 && plek === soorten.length - 1;
          return (
            <tr key={soort.id} className={nieuw ? styles.nieuw : undefined}>
              <td>
                <code>{soort.code}</code>
                {soort.erbij && <span className={styles.erbij}>{soort.erbij}</span>}
                {nieuw && <span className={styles.label}>nieuw</span>}
                {metLes && (
                  <span className={styles.erbij}>
                    Uitleg: <Link to={`/docs/${soort.les}`}>{soort.titel}</Link>
                  </span>
                )}
              </td>
              <td data-kop={KOLOMMEN[1]}>{soort.krijgt}</td>
              <td data-kop={KOLOMMEN[2]}>{soort.kies}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
