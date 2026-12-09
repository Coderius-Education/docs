import Link from '@docusaurus/Link';
import type { ReactNode } from 'react';
import { type Leerdoelen, projectenOpNiveau } from '../../leerdoelen';
import styles from './styles.module.css';

/**
 * Op een niveau met projecten (Algoritmiek, niveau 1): waar je op beoordeeld
 * wordt, en wat alleen hulp is. De concepten zijn die van de projecten zelf;
 * de lessen die bij elk concept staan, helpen je erheen en tellen niet mee.
 * Zonder dit blok las een leerling de lijst met lessen als de lijst van wat
 * hij moest inleveren.
 *
 * Het staat op het overzicht (met een link naar de pagina van het niveau) en
 * bovenaan die pagina zelf (`opPagina`: de concepten staan dan hieronder).
 */
export default function ProjectenUitleg({
  leerdoelen,
  opPagina = false,
}: {
  leerdoelen: Leerdoelen;
  opPagina?: boolean;
}): ReactNode {
  const niveau = leerdoelen.projecten?.niveau;
  const projecten = niveau ? projectenOpNiveau(leerdoelen, niveau) : null;
  if (!niveau || !projecten) return null;
  const label = leerdoelen.niveaus.find((n) => n.id === niveau)?.label ?? niveau;
  return (
    <dl className={styles.uitleg} data-projecten-uitleg>
      <div>
        <dt>Waar je op beoordeeld wordt</dt>
        <dd>
          De concepten van de projecten die je maakt.{' '}
          {opPagina ? (
            'Ze staan hieronder, per project.'
          ) : (
            <>
              Ze staan per project op de pagina van{' '}
              <Link to={`/leerdoelen/niveau-${niveau}`}>{label}</Link>.
            </>
          )}
        </dd>
      </div>
      <div>
        <dt>Wat je daarbij helpt</dt>
        <dd>
          {hoofdletter(projecten.hulp ?? 'de lessen bij elk concept')}. Bij elk concept staat in
          welke les je het leert. Die lessen tellen zelf niet mee: je docent kijkt naar je project.
        </dd>
      </div>
    </dl>
  );
}

function hoofdletter(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}
