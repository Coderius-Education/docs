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
  telwoord,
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
 * blok Keuze met de projecten waaruit je kiest (een deel voor basis, en nog
 * een deel erbij voor gevorderd). Elk project is een kaart
 * met zijn concepten als lijst, en draagt zelf ook het label van zijn blok:
 * zes projecten onder elkaar die er hetzelfde uitzagen, met alleen een kop
 * ertussen, lieten halverwege de pagina niet zien in welk deel je zat. De
 * moeilijkheid volgt daar het project, dus een tabel met een kolom per
 * moeilijkheid zou per project één lege kolom hebben. Een onderwerp dat geen
 * project is (Python), staat bovenaan als eigen blok in dezelfde vorm, met
 * bij elk concept de projecten waarvoor je het nodig hebt (`gebruiktIn`); en
 * elke kaart noemt wat dat project erbij heeft. Eén blok "Python gebruik je
 * in elk project" klopte niet (dictionaries zitten niet in Tic-Tac-Toe) en
 * zei een leerling niet wat bij zijn project hoorde.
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
  // In een kaart staat de moeilijkheid niet in een kolomkop: een concept op
  // expert draagt daar zelf zijn label.
  const rij = (c: LeerdoelConcept, metExpert = false) => (
    <li key={c.id}>
      {c.concept}
      {metExpert && c.niveau[niveau] === 'expert' && (
        <>
          {' '}
          <Moeilijkheid id="expert" />
        </>
      )}
      {notitie(c) && <span className={styles.was}>{notitie(c)}</span>}
      {c.toelichting && <span className={styles.toelichting}>{c.toelichting}</span>}
      <Lessen concept={c} />
    </li>
  );
  const projecten = projectenOpNiveau(leerdoelen, niveau);
  const Subkop = kop === 'h2' ? 'h3' : 'h4';
  // Een keuzeproject is basis of gevorderd naar wat je kiest: het draagt
  // het label Keuze, niet dat van een moeilijkheid.
  const label = (m: 'basis' | 'keuze') =>
    m === 'basis' ? (
      <Moeilijkheid id="basis" />
    ) : (
      <span className={`${styles.badge} ${styles.gevorderd}`}>Keuze</span>
    );
  const alleProjecten = projecten
    ? [...projecten.basis, ...(projecten.keuze?.projecten ?? [])]
    : [];
  const inProjecten = (c: LeerdoelConcept) =>
    alleProjecten.filter((p) => c.gebruiktIn?.includes(p.onderwerp.id));
  const overal = (c: LeerdoelConcept) => inProjecten(c).length === alleProjecten.length;
  const labelVan = (onderwerpId: string) =>
    leerdoelen.onderwerpen.find((o) => o.id === onderwerpId)?.label ?? onderwerpId;
  const project = (
    { onderwerp, concepten, start, dubbel, gedeeld: gebruikt }: ProjectOpNiveau,
    m: 'basis' | 'keuze',
  ) => (
    <section
      key={onderwerp.id}
      id={`project-${onderwerp.id}`}
      className={styles.project}
      data-project={onderwerp.id}
    >
      <Subkop className={styles.projectKop}>
        <span className={styles.projectNaam}>{onderwerp.label}</span>
        {label(m)}
        {dubbel && <span className={styles.was}>telt voor twee projecten</span>}
      </Subkop>
      {start?.pad && (
        <p className={styles.start}>
          Het project start je bij{' '}
          <Link to={start.pad} autoAddBaseUrl={false}>
            {start.titel}
          </Link>
          .
        </p>
      )}
      <ul className={styles.concepten}>{concepten.map((c) => rij(c, true))}</ul>
      {/* De Python van dit project. Wat voor elk project geldt, staat één
          keer in het blok bovenaan; hier alleen wat dit project erbij heeft.
          Eerst stond in elke kaart de hele rij: 42 van de 52 labels waren
          in alle zes de kaarten dezelfde. */}
      {[...new Set(gebruikt.map((c) => c.onderwerp))].map((o) => {
        const hier = gebruikt.filter((c) => c.onderwerp === o);
        const eigen = hier.filter((c) => !overal(c));
        return (
          <div key={o} className={styles.gebruikt} data-gebruikt={o}>
            <p>
              <span className={styles.gebruiktKop}>{labelVan(o)} bij dit project:</span>{' '}
              {hier.length > eigen.length && 'wat voor elk project geldt (zie bovenaan)'}
              {hier.length > eigen.length && (eigen.length > 0 ? ', en ook' : '.')}
            </p>
            {eigen.length > 0 && (
              <ul>
                {eigen.map((c) => (
                  <li key={c.id}>{c.concept}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
  // Een blok per moeilijkheid: de balk zegt met het label en de regel wat dit
  // deel is, de kaarten eronder zijn de projecten.
  const groep = (
    m: 'basis' | 'keuze',
    titel: string,
    lijst: ProjectOpNiveau[],
    extra?: ReactNode,
  ) => (
    <section
      className={[styles.blok, m === 'keuze' && styles.blokKeuze].filter(Boolean).join(' ')}
      aria-labelledby={`${id}-blok-${m}`}
    >
      <div className={styles.blokKop}>
        <Kop id={`${id}-blok-${m}`}>
          {label(m)} {titel}
        </Kop>
        {extra}
      </div>
      <div className={styles.projecten}>{lijst.map((p) => project(p, m))}</div>
    </section>
  );
  const keuze = projecten?.keuze ?? null;
  const voorTwee = keuze?.projecten.filter((p) => p.dubbel) ?? [];
  // Naast de projecten: de Python waarop je beoordeeld wordt, als blok in
  // dezelfde vorm. Bij één moeilijkheid staat het label in de balk, anders
  // boven elke lijst.
  // "Voor elk project", of de projecten bij naam, in de volgorde van de pagina.
  const waar = (c: LeerdoelConcept) => {
    const inProject = inProjecten(c);
    if (inProject.length === 0) return null;
    return overal(c)
      ? 'Voor elk project'
      : `Voor ${opsomming(inProject.map((p) => p.onderwerp.label))}`;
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
  const gedeeld = ({
    onderwerp,
    concepten: rijen,
  }: NonNullable<typeof projecten>['overig'][number]) => {
    const soorten = CONCEPT_MOEILIJKHEDEN.filter((m) => rijen.some((c) => c.niveau[niveau] === m));
    const lijst = (m: string) => (
      <ul className={`${styles.concepten} ${styles.gedeeld}`}>
        {rijen.filter((c) => c.niveau[niveau] === m).map(gedeeldeRij)}
      </ul>
    );
    return (
      <section
        key={onderwerp.id}
        className={styles.blok}
        aria-labelledby={`${id}-onderwerp-${onderwerp.id}`}
        data-gedeeld={onderwerp.id}
      >
        <div className={styles.blokKop}>
          <Kop id={`${id}-onderwerp-${onderwerp.id}`}>
            {soorten.length === 1 && (
              <>
                <Moeilijkheid id={soorten[0]} />{' '}
              </>
            )}
            {onderwerp.label} waarop je beoordeeld wordt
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
  // Op een niveau met projecten staat alles in blokken; anders een tabel
  // per onderwerp.
  const onderwerpen = projecten ? [] : onderwerpenOpNiveau(leerdoelen, niveau);
  return (
    <>
      {projecten?.overig.map(gedeeld)}
      {projecten &&
        groep(
          'basis',
          `${projecten.basis.length === 1 ? 'Dit project' : 'Deze projecten'} maakt iedereen`,
          projecten.basis,
        )}
      {keuze &&
        groep(
          'keuze',
          keuze.basis > 0
            ? `Kies er ${telwoord(keuze.basis)} bij voor basis, en nog ${telwoord(keuze.gevorderd)} voor gevorderd`
            : `Kies er ${aantalProjecten(keuze.gevorderd)} bij voor gevorderd`,
          keuze.projecten,
          voorTwee.length > 0 && (
            <p>
              {opsomming(voorTwee.map((p) => p.onderwerp.label))}{' '}
              {voorTwee.length === 1 ? 'telt' : 'tellen'} voor twee
              {keuze.basis + keuze.gevorderd === 2
                ? `: kies je ${voorTwee.length === 1 ? 'dat' : 'er een van'}, dan heb je gevorderd`
                : ''}
              .
            </p>
          ),
        )}
      {onderwerpen.map(({ onderwerp, concepten: rijen }) => {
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
                          {rijen.filter((c) => c.niveau[niveau] === m).map((c) => rij(c))}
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
