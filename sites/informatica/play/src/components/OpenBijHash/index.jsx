import { useLocation } from '@docusaurus/router';
import { useEffect } from 'react';

/**
 * Opent het uitklapblok waar het adres naar wijst. De pagina "Ik krijg een
 * foutmelding" heeft per soort fout een uitklapblok; de melding boven een
 * veld linkt naar dat blok (`#nameerror`). Een browser schuift naar een blok
 * dat dicht is, maar opent het niet: de leerling zag dan een rij dichte
 * blokken en moest de zijne zelf zoeken.
 */
export function openBlok(id, document) {
  if (!id) return null;
  const doel = document.getElementById(id);
  const blok = doel?.closest('details');
  if (!blok) return null;
  // Het uitklapblok van Docusaurus houdt zelf bij of het open is: een klik op
  // de samenvatting opent het zoals een leerling dat doet.
  if (!blok.open) blok.querySelector('summary')?.click();
  return blok;
}

export default function OpenBijHash() {
  const { hash } = useLocation();
  useEffect(() => {
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Een adres met een los procentteken: dan zoals het er staat.
    }
    const blok = openBlok(id, document);
    if (!blok) return;
    // Onder de navbar, die bovenaan blijft staan.
    blok.style.scrollMarginTop = 'calc(var(--ifm-navbar-height) + 0.5rem)';
    blok.scrollIntoView({ block: 'start' });
  }, [hash]);
  return null;
}
