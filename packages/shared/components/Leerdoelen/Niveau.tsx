import Link from '@docusaurus/Link';
import { type ReactNode, useId } from 'react';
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
 * de projecten: een blok Basis met de projecten die iedereen maakt, en een
 * blok Gevorderd met de projecten waaruit je kiest. Elk project is een kaart
 * met zijn concepten als lijst, en draagt zelf ook het label van zijn blok:
 * zes projecten onder elkaar die er hetzelfde uitzagen, met alleen een kop
 * ertussen, lieten halverwege de pagina niet zien in welk deel je zat. De
 * moeilijkheid volgt daar het project, dus een tabel met een kolom per
 * moeilijkheid zou per project één lege kolom hebben. Een onderwerp dat geen
 * project is (Python), staat bovenaan als eigen blok in dezelfde vorm, met
 * bij elk concept de projecten waarin je het gebruikt (`gebruiktIn`); en elke
 * kaart noemt de Python van dat project. Eén blok "Python gebruik je in elk
 * project" klopte niet (de while-loop zit in geen van de twee verplichte
 * projecten) en zei een leerling niet wat bij zijn project hoorde.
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
  const id = useId();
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
  const labelVan = (onderwerpId: string) =>
    leerdoelen.onderwerpen.find((o) => o.id === onderwerpId)?.label ?? onderwerpId;
  const project = (
    { onderwerp, concepten, start, dubbel, gedeeld: gebruikt }: ProjectOpNiveau,
    m: 'basis' | 'gevorderd',
  ) => (
    <section key={onderwerp.id} className={styles.project} data-project={onderwerp.id}>
      <Subkop className={styles.projectKop}>
        <span className={styles.projectNaam}>{onderwerp.label}</span>
        <Moeilijkheid id={m} />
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
      {/* Wat je hier gebruikt zonder dat het van dit project is, per
          onderwerp: "Python in dit project". */}
      {[...new Set(gebruikt.map((c) => c.onderwerp))].map((o) => (
        <div key={o} className={styles.gebruikt} data-gebruikt={o}>
          <span className={styles.gebruiktKop}>{labelVan(o)} in dit project</span>
          <ul>
            {gebruikt
              .filter((c) => c.onderwerp === o)
              .map((c) => (
                <li key={c.id}>{c.concept}</li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
  // Een blok per moeilijkheid: de balk zegt met het label en de regel wat dit
  // deel is, de kaarten eronder zijn de projecten.
  const groep = (
    m: 'basis' | 'gevorderd',
    titel: string,
    lijst: ProjectOpNiveau[],
    extra?: ReactNode,
  ) => (
    <section
      className={[styles.groep, m === 'gevorderd' && styles.groepGevorderd]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={`${id}-${m}`}
    >
      <div className={styles.groepKop}>
        <Kop id={`${id}-${m}`}>
          <Moeilijkheid id={m} /> {titel}
        </Kop>
        {extra}
      </div>
      <div className={styles.projecten}>{lijst.map((p) => project(p, m))}</div>
    </section>
  );
  const voorTwee = projecten?.gevorderd?.projecten.filter((p) => p.dubbel) ?? [];
  // Naast de projecten: wat elk project gebruikt, als blok in dezelfde vorm.
  // Bij één moeilijkheid staat het label in de balk, anders boven elke lijst.
  const alleProjecten = projecten
    ? [...projecten.basis, ...(projecten.gevorderd?.projecten ?? [])]
    : [];
  // "In elk project", of de projecten bij naam, in de volgorde van de pagina.
  const waar = (c: LeerdoelConcept) => {
    const inProject = alleProjecten.filter((p) => c.gebruiktIn?.includes(p.onderwerp.id));
    if (inProject.length === 0) return null;
    return inProject.length === alleProjecten.length
      ? 'In elk project'
      : `In ${opsomming(inProject.map((p) => p.onderwerp.label))}`;
  };
  const gedeeldeRij = (c: LeerdoelConcept) => (
    <li key={c.id}>
      {c.concept}
      {notitie(c) && <span className={styles.was}>{notitie(c)}</span>}
      {waar(c) && <span className={styles.inProject}>{waar(c)}</span>}
      {c.toelichting && <span className={styles.toelichting}>{c.toelichting}</span>}
      <Lessen concept={c} />
    </li>
  );
  const gedeeld = ({ onderwerp, concepten: rijen }: (typeof onderwerpen)[number]) => {
    const soorten = CONCEPT_MOEILIJKHEDEN.filter((m) => rijen.some((c) => c.niveau[niveau] === m));
    const lijst = (m: string) => (
      <ul className={`${styles.concepten} ${styles.gedeeld}`}>
        {rijen.filter((c) => c.niveau[niveau] === m).map(gedeeldeRij)}
      </ul>
    );
    return (
      <section
        key={onderwerp.id}
        className={styles.groep}
        aria-labelledby={`${id}-${onderwerp.id}`}
        data-gedeeld={onderwerp.id}
      >
        <div className={styles.groepKop}>
          <Kop id={`${id}-${onderwerp.id}`}>
            {soorten.length === 1 && (
              <>
                <Moeilijkheid id={soorten[0]} />{' '}
              </>
            )}
            {onderwerp.label} in de projecten
            {nieuwOnderwerp.has(onderwerp.id) && (
              <span className={styles.was}>
                nieuw op {leerdoelen.niveaus.find((n) => n.id === niveau)?.label}
              </span>
            )}
          </Kop>
        </div>
        {soorten.length === 1
          ? lijst(soorten[0])
          : soorten.map((m) => (
              <div key={m} className={styles.gedeeldDeel}>
                <Moeilijkheid id={m} />
                {lijst(m)}
              </div>
            ))}
      </section>
    );
  };
  const onderwerpen = projecten?.overig ?? onderwerpenOpNiveau(leerdoelen, niveau);
  return (
    <>
      {projecten?.overig.map(gedeeld)}
      {projecten &&
        groep(
          'basis',
          `${projecten.basis.length === 1 ? 'Dit project' : 'Deze projecten'} maakt iedereen`,
          projecten.basis,
        )}
      {projecten?.gevorderd &&
        groep(
          'gevorderd',
          `Kies er ${aantalProjecten(projecten.gevorderd.aantal)} bij`,
          projecten.gevorderd.projecten,
          voorTwee.length > 0 && (
            <p>
              {opsomming(voorTwee.map((p) => p.onderwerp.label))}{' '}
              {voorTwee.length === 1 ? 'telt' : 'tellen'} voor twee.
            </p>
          ),
        )}
      {(projecten ? [] : onderwerpen).map(({ onderwerp, concepten: rijen }) => {
        const kolommen = kolommenVoorOnderwerp(leerdoelen, niveau, rijen);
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
