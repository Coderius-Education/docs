import Link from '@docusaurus/Link';
import type { ReactNode } from 'react';
import {
  CONCEPT_MOEILIJKHEDEN,
  type LeerdoelConcept,
  type Leerdoelen,
  type ProjectOpNiveau,
  aantalProjecten,
  kolommenVoorOnderwerp,
  moeilijkheid,
  onderwerpenOpNiveau,
  opsomming,
  projectenOpNiveau,
  verschilTelling,
  verschillen,
} from '../../leerdoelen';
import Lessen from './Lessen';
import Moeilijkheid from './Moeilijkheid';
import styles from './styles.module.css';

/**
 * Eén niveau van een cursus: per onderwerp de concepten, verdeeld over basis,
 * gevorderd en expert (zie kolommenVoorOnderwerp).
 *
 * Op een niveau met projecten (Algoritmiek, niveau 1) is de indeling die van
 * de projecten: eerst de projecten die iedereen maakt, dan de projecten
 * waaruit je voor gevorderd kiest, elk met zijn concepten als lijst. De
 * moeilijkheid volgt daar het project, dus een tabel met een kolom per
 * moeilijkheid zou per project één lege kolom hebben. Een onderwerp dat geen
 * project is (Python), houdt zijn tabel, met alleen de kolommen die het heeft.
 */
export default function Niveau({
  leerdoelen,
  niveau,
  kop = 'h3',
}: {
  leerdoelen: Leerdoelen;
  niveau: string;
  kop?: 'h2' | 'h3';
}): ReactNode {
  const Kop = kop;
  // Wat anders is dan het niveau ervoor (zonder tentamen) krijgt een
  // labeltje, zodat je op deze pagina ziet wat er verandert. Een concept dat
  // op een niveau nog eerder al stond, is "weer erbij", niet nieuw.
  // Een onderwerp dat hier begint (fullstack niveau 3: Linux, Veiligheid,
  // Online zetten) krijgt het label één keer, bij zijn kop; anders stond
  // "nieuw" bij elke rij.
  const verschil = verschillen(leerdoelen).find((v) => v.naar.id === niveau);
  const nieuwOnderwerp = new Set(
    verschilTelling(leerdoelen, niveau)?.nieuweOnderwerpen.map((o) => o.id),
  );
  const labels = new Map<string, string>();
  for (const { soort, concepten } of verschil?.groepen ?? []) {
    for (const { concept, was, eerder } of concepten) {
      const bij = (m: string, n: { label: string }) =>
        `${moeilijkheid(m).label.toLowerCase()} op ${n.label}`;
      if (soort === 'erbij') {
        if (!eerder && nieuwOnderwerp.has(concept.onderwerp)) continue;
        labels.set(
          concept.id,
          eerder ? `weer erbij, was ${bij(eerder.moeilijkheid, eerder.niveau)}` : 'nieuw',
        );
      } else if (soort !== 'valt-af' && was && verschil) {
        labels.set(concept.id, `was ${bij(was, verschil.van)}`);
      }
    }
  }
  const notitie = (c: { id: string }) => labels.get(c.id) ?? null;
  const rij = (c: LeerdoelConcept) => (
    <li key={c.id}>
      {c.concept}
      {notitie(c) && <span className={styles.was}>{notitie(c)}</span>}
      {c.toelichting && <span className={styles.toelichting}>{c.toelichting}</span>}
      <Lessen concept={c} />
    </li>
  );
  const projecten = projectenOpNiveau(leerdoelen, niveau);
  const Subkop = kop === 'h2' ? 'h3' : 'h4';
  const project = ({ onderwerp, concepten, start, dubbel }: ProjectOpNiveau) => (
    <section key={onderwerp.id} className={styles.project}>
      <Subkop>
        {onderwerp.label}
        {dubbel && <span className={styles.was}>telt voor twee</span>}
      </Subkop>
      {start?.pad && (
        <p className={styles.start}>
          Begin bij{' '}
          <Link to={start.pad} autoAddBaseUrl={false}>
            {start.titel}
          </Link>
          .
        </p>
      )}
      <ul className={styles.concepten}>{concepten.map(rij)}</ul>
    </section>
  );
  const onderwerpen = projecten?.overig ?? onderwerpenOpNiveau(leerdoelen, niveau);
  return (
    <>
      {projecten && (
        <section>
          <Kop>
            Basis: {projecten.basis.length === 1 ? 'dit project' : 'deze projecten'} maakt iedereen
          </Kop>
          {projecten.basis.map(project)}
        </section>
      )}
      {projecten?.gevorderd && (
        <section>
          <Kop>Gevorderd: {aantalProjecten(projecten.gevorderd.aantal)} erbij</Kop>
          <p>
            Je kiest zelf uit{' '}
            {opsomming(projecten.gevorderd.projecten.map((p) => p.onderwerp.label))}.
          </p>
          {projecten.gevorderd.projecten.map(project)}
        </section>
      )}
      {onderwerpen.map(({ onderwerp, concepten: rijen }) => {
        // Naast de projecten heeft een onderwerp alleen zijn eigen kolommen:
        // gevorderd zit daar in de projecten, niet in een lege kolom.
        const kolommen = projecten
          ? CONCEPT_MOEILIJKHEDEN.filter((m) => rijen.some((c) => c.niveau[niveau] === m))
          : kolommenVoorOnderwerp(leerdoelen, niveau, rijen);
        const groepen = leerdoelen.gevorderdInGroepen?.[niveau]?.[onderwerp.id];
        const metGevorderd = [
          ...new Set(
            rijen
              .filter((c) => c.niveau[niveau] === 'gevorderd' || c.niveau[niveau] === 'expert')
              .map((c) => c.groep)
              .filter((g): g is string => Boolean(g)),
          ),
        ];
        return (
          <section key={onderwerp.id}>
            <Kop>
              {onderwerp.label}
              {nieuwOnderwerp.has(onderwerp.id) && (
                <span className={styles.was}>
                  nieuw op {leerdoelen.niveaus.find((n) => n.id === niveau)?.label}
                </span>
              )}
            </Kop>
            {groepen && (
              <p>
                Voor gevorderd heb je hier een concept op gevorderd of expert nodig in minstens{' '}
                {groepen} van deze groepen: {metGevorderd.join(', ')}.
              </p>
            )}
            <div className={styles.schuif}>
              <table className={`${styles.tabel} ${styles.kolommen}`}>
                <thead>
                  <tr>
                    {kolommen.map((m) => (
                      <th key={m} scope="col">
                        <Moeilijkheid id={m} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {kolommen.map((m) => (
                      <td key={m}>
                        <ul className={styles.concepten}>
                          {rijen.filter((c) => c.niveau[niveau] === m).map(rij)}
                        </ul>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}
