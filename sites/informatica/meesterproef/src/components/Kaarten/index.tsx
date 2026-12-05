import { SITES_BY_ID, routeUrl } from '@coderius/shared/sites';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { BEGELEID } from '../../data/begeleid';
import styles from './styles.module.css';

// Kaarten voor de pagina's van de meesterproef: de vier soorten projecten,
// de cursussen bij een begeleid project en de voorbeelden van op avontuur.
// Een kaart is een kop, een of twee etiketten en een korte tekst.

type Etiket = 'Leerdoel' | 'Maakdoel' | 'Begeleid' | 'Op avontuur';

const SOORT_ETIKET: Record<Etiket, string> = {
  Leerdoel: styles.doel,
  Maakdoel: styles.doel,
  Begeleid: styles.hulp,
  'Op avontuur': styles.hulp,
};

export function Kaarten({
  kolommen = 2,
  children,
}: {
  kolommen?: 2 | 3;
  children: ReactNode;
}) {
  return <div className={clsx(styles.kaarten, kolommen === 3 && styles.drie)}>{children}</div>;
}

export function Kaart({
  titel,
  etiketten = [],
  href,
  children,
}: {
  titel: string;
  etiketten?: Etiket[];
  /** Een link op de titel; een cursus opent in een nieuw tabblad. */
  href?: string;
  children: ReactNode;
}) {
  return (
    <article className={styles.kaart}>
      {etiketten.length > 0 && (
        <p className={styles.etiketten}>
          {etiketten.map((e) => (
            <span key={e} className={clsx(styles.etiket, SOORT_ETIKET[e])}>
              {e}
            </span>
          ))}
        </p>
      )}
      {/* Een h3 zonder id: de kaarten horen niet in de inhoudsopgave. */}
      <Heading as="h3" className={styles.titel}>
        {href ? (
          <Link href={href} target="_blank" rel="noopener noreferrer">
            {titel}
          </Link>
        ) : (
          titel
        )}
      </Heading>
      <div className={styles.tekst}>{children}</div>
    </article>
  );
}

/** De twee keuzes naast elkaar: vier soorten projecten, elk met een voorbeeld. */
export function Soorten() {
  return (
    <Kaarten>
      <Kaart titel="Leren met een cursus" etiketten={['Leerdoel', 'Begeleid']}>
        Je volgt een cursus die je nog niet deed, en laat zien wat je ervan leerde. Bijvoorbeeld
        Algoritmes, Fullstack of Embedded.
      </Kaart>
      <Kaart titel="Maken met een cursus" etiketten={['Maakdoel', 'Begeleid']}>
        Je bouwt iets eigens met wat een cursus je leert. Bijvoorbeeld een game in Godot, een
        website met een eigen back-end of een robot.
      </Kaart>
      <Kaart titel="Leren op avontuur" etiketten={['Leerdoel', 'Op avontuur']}>
        Je leert iets waar hier geen cursus voor is, en zoekt zelf uit hoe het werkt. Bijvoorbeeld
        een taal als C++ of C#.
      </Kaart>
      <Kaart titel="Maken op avontuur" etiketten={['Maakdoel', 'Op avontuur']}>
        Je maakt iets met gereedschap dat je zelf uitzoekt. Bijvoorbeeld een 3D-model of een
        animatie in Blender, of een programma in C++ of C#.
      </Kaart>
    </Kaarten>
  );
}

/**
 * De cursussen waar een begeleid project op kan steunen. Eén raster van
 * kleine kaarten, elk met de soort project erboven: per soort een eigen rij
 * was 350 pixels te lang voor een scherm.
 */
export function Cursussen() {
  return (
    <div className={styles.cursussen}>
      {BEGELEID.flatMap((groep) =>
        groep.cursussen.map((id) => {
          const cursus = SITES_BY_ID[id];
          return (
            <article key={id} className={clsx(styles.kaart, styles.klein)}>
              <p className={styles.soort}>{groep.titel}</p>
              <Heading as="h3" className={styles.titel}>
                <Link href={routeUrl(id, '/')} target="_blank" rel="noopener noreferrer">
                  {cursus.label}
                </Link>
              </Heading>
              <p className={styles.tekst}>{cursus.description}</p>
            </article>
          );
        }),
      )}
    </div>
  );
}
