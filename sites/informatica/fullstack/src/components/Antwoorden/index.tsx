import Link from '@docusaurus/Link';
import type { ReactElement } from 'react';
import { totEnMet } from './soorten';
import styles from './styles.module.css';

// De tabel met wat een endpoint kan teruggeven (zie soorten.ts). In een les
// toont hij de soorten tot en met die les, en de laatste is de nieuwe:
// `<Antwoorden tot="template" />`. Zonder `tot` staan ze er allemaal, met een
// link naar de les die de soort uitlegt (Endpoints op een rij).
//
// Welke rij nieuw is, staat er als woord bij: een kleur alleen is er op papier
// en voor een schermlezer niet.
export default function Antwoorden({ tot }: { tot?: string }): ReactElement {
  const soorten = totEnMet(tot);
  const metLes = tot === undefined;
  return (
    <table className={styles.antwoorden}>
      <thead>
        <tr>
          <th scope="col">Je schrijft</th>
          <th scope="col">De browser krijgt</th>
          <th scope="col">Kies dit voor</th>
          {metLes && <th scope="col">Uitleg</th>}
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
              </td>
              <td>{soort.krijgt}</td>
              <td>{soort.kies}</td>
              {metLes && (
                <td>
                  <Link to={`/docs/${soort.les}`}>{soort.titel}</Link>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
