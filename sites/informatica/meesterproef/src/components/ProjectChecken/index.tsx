import { Checker } from '@coderius/checker/Checker';
import { MAX_VIDEO_FILE_SIZE } from '@coderius/checker/readFiles';
import type { ReactNode } from 'react';
import { meesterproefConfig } from '../../checker/config';
import { Kaart } from '../Kaarten';
import styles from './styles.module.css';

// Project checken voor de leerling. De pagina past op één scherm: de uitleg
// staat onder het uploadvak tot er iets is geüpload, en maakt dan plaats
// voor het overzicht en de beelden (config.compact van de algemene nakijker).

function Uitleg(): ReactNode {
  const mb = MAX_VIDEO_FILE_SIZE / (1024 * 1024);
  return (
    <div className={styles.uitleg}>
      <Kaart titel="Dit telt niet mee">
        <ul>
          <li>
            Wat een programma zelf aanmaakt, zoals een <code>.exe</code> of de mappen{' '}
            <code>bin</code> en <code>obj</code>.
          </li>
          <li>
            Wat van een ander is: een bibliotheek, en mappen als <code>node_modules</code> en{' '}
            <code>.git</code>.
          </li>
        </ul>
      </Kaart>
      <Kaart titel="Laat zien hoe het eruitziet">
        <p>
          Zet schermafbeeldingen of een korte video in een map <code>screenshots</code> in je
          projectmap. Je docent ziet dan je project zonder het te hoeven starten. Een video mag
          hooguit {mb} MB zijn.
        </p>
      </Kaart>
    </div>
  );
}

export default function ProjectChecken(): ReactNode {
  return <Checker config={meesterproefConfig} variant="leerling" voorUpload={<Uitleg />} />;
}
