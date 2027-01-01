import Link from '@docusaurus/Link';
import type { ReactNode } from 'react';
import {
  type Leerdoelen,
  aantalProjecten,
  opsomming,
  projectenOpNiveau,
  telwoord,
} from '../../leerdoelen';
import styles from './styles.module.css';

/**
 * Op een niveau met projecten (Algoritmiek, niveau 1): wat je maakt voor
 * basis en voor gevorderd, waar je op beoordeeld wordt, en wat alleen hulp is. De concepten zijn die van de projecten zelf;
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
  // De regel in zinnen: wat iedereen maakt, wat je erbij kiest voor basis en
  // wat nog voor gevorderd.
  const vast = projecten.basis.map((p) => p.onderwerp.label);
  const k = projecten.keuze;
  const voorTwee = k?.projecten.filter((p) => p.dubbel).map((p) => p.onderwerp.label) ?? [];
  const regel = [
    k && k.basis > 0
      ? `Voor basis ${aantalProjecten(vast.length + k.basis)}: ${opsomming([...vast, `${telwoord(k.basis)} naar keuze`])}.`
      : `Voor basis: ${opsomming(vast)}.`,
    k
      ? `Voor gevorderd maak je er ${k.basis > 0 ? 'nog ' : ''}${telwoord(k.gevorderd)} naar keuze bij.`
      : '',
    k ? `Je kiest uit ${opsomming(k.projecten.map((p) => p.onderwerp.label))}.` : '',
    voorTwee.length > 0
      ? `${opsomming(voorTwee)} ${voorTwee.length === 1 ? 'telt' : 'tellen'} voor twee${
          k && k.basis + k.gevorderd === 2
            ? `: kies je ${voorTwee.length === 1 ? 'dat' : 'er een van'}, dan heb je gevorderd`
            : ''
        }.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  // Wat naast de projecten meetelt (Python): de rijen die bij geen project
  // horen. Het vak zei eerst alleen "de concepten van de projecten", terwijl
  // het eerste blok eronder Python is.
  const erbij = projecten.overig.map((o) => o.onderwerp.label);
  return (
    <dl className={styles.uitleg} data-projecten-uitleg>
      <div>
        <dt>Wat je maakt</dt>
        <dd>{regel}</dd>
      </div>
      <div>
        <dt>Waar je op beoordeeld wordt</dt>
        <dd>
          De concepten van de projecten die je maakt
          {erbij.length > 0 ? `, met ${opsomming(erbij)} erbij` : ''}.{' '}
          {opPagina ? (
            erbij.length > 0 ? (
              `Ze staan hieronder: eerst ${opsomming(erbij)}, dan per project.`
            ) : (
              'Ze staan hieronder, per project.'
            )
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
          {/* "Lessen" zijn hier de lespagina's. Eerst stond er "die lessen
              tellen niet mee: je docent kijkt naar je project", terwijl de
              uitleg van het cijfer zegt dat de docent ook tijdens de lessen
              kijkt. En niet elk concept heeft een les. */}
          {projecten.hulp
            ? `${hoofdletter(projecten.hulp)}. Bij een concept staat de les waar je het leert.`
            : 'De lessen die bij een concept staan.'}{' '}
          Die lessen zijn de weg naar een project, geen leerdoel op zich.
          {projecten.route?.pad && (
            <>
              {' '}
              Hoe ze op elkaar volgen, staat op{' '}
              <Link to={projecten.route.pad} autoAddBaseUrl={false}>
                {projecten.route.titel}
              </Link>
              .
            </>
          )}
        </dd>
      </div>
    </dl>
  );
}

function hoofdletter(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}
