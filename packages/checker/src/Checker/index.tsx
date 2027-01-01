import BrowserOnly from '@docusaurus/BrowserOnly';
import type { ReactNode } from 'react';
import type { CheckerConfig } from '../types';
import type { CheckerVariant } from './CheckerInner';
import styles from './styles.module.css';

export interface CheckerProps {
  config: CheckerConfig;
  variant?: CheckerVariant;
  /**
   * Wat onder het uploadvak staat zolang de leerling niets heeft geüpload:
   * de uitleg over wat hij kan uploaden. Na de upload maakt hij plaats voor
   * het rapport.
   */
  voorUpload?: ReactNode;
}

export function Checker({ config, variant = 'leerling', voorUpload }: CheckerProps): ReactNode {
  return (
    <BrowserOnly fallback={<div className={styles.loading}>Checker laden...</div>}>
      {() => {
        const { CheckerInner } = require('./CheckerInner');
        return <CheckerInner config={config} variant={variant} voorUpload={voorUpload} />;
      }}
    </BrowserOnly>
  );
}

export default Checker;
