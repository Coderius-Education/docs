import { useInLesTab } from '@coderius/shared/components/LesTabs/paneel';
import BrowserOnly from '@docusaurus/BrowserOnly';
import React, { useEffect, useRef, useState } from 'react';
import { beschrijving } from './beschrijving';
import styles from './styles.module.css';

interface WokwiSimulatorProps {
  /** Wokwi project URL of ID */
  projectUrl: string;
  /** Hoogte van de simulator-iframe */
  height?: number;
  /** Optionele titel boven de simulator */
  title?: string;
}

// In een les-tabblad (zie de root-CLAUDE.md, Les-tabbladen) is de kaart om
// de simulator te starten één regel, en opent de simulator in een venster
// boven de les. Op het scherm met de code bleef er voor de simulator te
// weinig ruimte over: in Externe LED stond hij na de klik voor de helft
// onder de rand. De kaart van 250 pixels maakte zeven schermen te lang.
//
// Sluiten verbergt het venster; de simulator zelf blijft staan tot de
// leerling de pagina verlaat, net als buiten een tabblad. Eerst haalde
// sluiten de iframe weg, en was het circuit dat de leerling in Wokwi had
// gebouwd bij het opnieuw openen een leeg project. Sluiten moest hij wel:
// het venster dekt de opdracht en de tip af (WokwiSimulator.test.tsx).
function WokwiSimulatorInner({ projectUrl, height = 500, title }: WokwiSimulatorProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  // Of de simulator gestart is: vanaf dan staat de iframe in de pagina.
  const [showSimulator, setShowSimulator] = useState(false);
  const inTab = useInLesTab();
  const venster = useRef<HTMLDialogElement>(null);

  // Normaliseer URL: als het alleen een ID is, bouw de volledige URL
  const url = projectUrl.startsWith('http')
    ? projectUrl
    : `https://wokwi.com/projects/${projectUrl}`;
  const naam = title || 'Wokwi Simulator';

  useEffect(() => {
    const d = venster.current;
    if (inTab && showSimulator && d && !d.open) d.showModal();
  }, [inTab, showSimulator]);

  const simulator = (
    <>
      {!isLoaded && (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <p>Simulator wordt geladen...</p>
        </div>
      )}
      <iframe
        src={url}
        className={styles.iframe}
        style={inTab ? { opacity: isLoaded ? 1 : 0 } : { height, opacity: isLoaded ? 1 : 0 }}
        onLoad={() => setIsLoaded(true)}
        allow="cross-origin-isolated"
        title={naam}
      />
    </>
  );

  const kaart = (
    <div className={inTab ? styles.placeholderKlein : styles.placeholder}>
      <div className={styles.placeholderContent}>
        <h3>{naam}</h3>
        <p>{beschrijving(url)}</p>
        <button
          type="button"
          className={styles.launchButton}
          onClick={() => {
            setShowSimulator(true);
            venster.current?.showModal();
          }}
        >
          Start Simulator
        </button>
        <a className={styles.externalLink} href={url} target="_blank" rel="noopener noreferrer">
          Open in Wokwi ↗
        </a>
      </div>
    </div>
  );

  if (inTab) {
    return (
      <>
        {kaart}
        <dialog ref={venster} className={styles.venster} aria-label={naam}>
          <div className={styles.header}>
            <span>{naam}</span>
            <button type="button" className={styles.sluit} onClick={() => venster.current?.close()}>
              Sluiten
            </button>
          </div>
          {showSimulator && <div className={styles.vensterInhoud}>{simulator}</div>}
        </dialog>
      </>
    );
  }

  if (!showSimulator) return kaart;

  return (
    <div className={styles.wrapper}>
      {title && <div className={styles.header}>{title}</div>}
      {simulator}
    </div>
  );
}

export default function WokwiSimulator(props: WokwiSimulatorProps) {
  return (
    <BrowserOnly
      fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Simulator laden...</div>}
    >
      {() => <WokwiSimulatorInner {...props} />}
    </BrowserOnly>
  );
}
