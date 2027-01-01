import type { ReactNode } from 'react';
import SiteLink from '../SiteLink';
import { useAndereSite } from '../SiteLink/doelsite';
import { opsomming } from './logica';
import styles from './styles.module.css';

export type VoorkennisItem = {
  /** Registry-id van de cursus (bv. 'python'). Weglaten = huidige cursus. */
  site?: string;
  /** Pad binnen die cursus, bv. '/docs/basis/variabelen'. */
  to: string;
  /** Linktekst. */
  label: string;
};

/** Eén onderwerp: een link, met de naam van de cursus ervoor als het een andere is. */
function Onderwerp({ site, to, label }: VoorkennisItem): ReactNode {
  const andere = useAndereSite(site);
  return (
    <li>
      {andere && (
        <>
          <span className={styles.badge} title={andere.label}>
            {andere.label}
          </span>{' '}
        </>
      )}
      <SiteLink site={site} to={to}>
        {label}
      </SiteLink>
    </li>
  );
}

/**
 * Inklapbaar "Hier bouw je op verder"-blok (standaard dicht) met voorkennis-
 * links. Verwijst naar een andere cursus? Dan bouwt het component de absolute
 * URL uit de gedeelde site-registry en toont een klein cursus-badge. Binnen
 * dezelfde cursus wordt het een gewone interne link.
 *
 * De titel is bewust een geruststelling en geen eis: het blok is een vangnet
 * voor wie iets wil terugzoeken, geen toelatingstoets ("Wat moet je al
 * kennen?" bleek in de praktijk te scherp te klinken).
 *
 * De onderwerpen staan ook in de kop, zodat je ze ziet zonder te klikken:
 * een dicht blok met alleen de titel werd niet gelezen. Openklappen geeft de
 * links, met een zin die zegt waarvoor.
 */
export default function Voorkennis({
  items = [],
  title = 'Hier bouw je op verder',
}: {
  items?: VoorkennisItem[];
  title?: string;
}): ReactNode {
  if (items.length === 0) return null;

  return (
    <details className={styles.voorkennis}>
      <summary>
        <span>
          <span>{title}:</span>{' '}
          <span className={styles.onderwerpen}>{opsomming(items.map((i) => i.label))}</span>
        </span>
      </summary>
      <p className={styles.hint}>
        Weet je dit niet meer zeker? Lees het terug voordat je verdergaat.
      </p>
      <ul>
        {items.map((item) => (
          <Onderwerp key={`${item.site ?? ''}:${item.to}`} {...item} />
        ))}
      </ul>
    </details>
  );
}
