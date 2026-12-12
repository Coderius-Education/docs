import { useEffect, useState } from 'react';

// De lettergrootte van de editors: één keuze voor elke editor van elke cursus.
// Een leerling die grotere letters nodig heeft (of een docent op de beamer),
// wil ze overal. De sleutel gaat daarom bewust niet door storageKey(), net als
// de kleurmodus van Docusaurus (zie opslag.js).

export const LETTERGROOTTE_SLEUTEL = 'coderius:editor-lettergrootte';

/** De stappen van A− en A+, als factor op de gewone maat van de editor. */
export const STAPPEN = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6] as const;

const GEWIJZIGD = 'coderius:lettergrootte';

// Wat er gekozen is als de browser niets laat bewaren (een privévenster).
let gekozen = 1;

function geldig(waarde: number): boolean {
  return (STAPPEN as readonly number[]).includes(waarde);
}

/** De bewaarde factor, of 1. */
export function leesSchaal(): number {
  try {
    const bewaard = Number(window.localStorage.getItem(LETTERGROOTTE_SLEUTEL));
    if (geldig(bewaard)) return bewaard;
  } catch {
    // Opslag dicht: de keuze van deze pagina.
  }
  return gekozen;
}

/** De factor één stap kleiner (-1) of groter (1), binnen de stappen. */
export function stap(schaal: number, richting: -1 | 1): number {
  const plek = (STAPPEN as readonly number[]).indexOf(schaal);
  const nu = plek < 0 ? STAPPEN.indexOf(1) : plek;
  const volgende = Math.min(STAPPEN.length - 1, Math.max(0, nu + richting));
  return STAPPEN[volgende];
}

/** Bewaart de factor en zegt het tegen elke editor op de pagina. */
export function zetSchaal(schaal: number): void {
  if (!geldig(schaal)) return;
  gekozen = schaal;
  try {
    if (schaal === 1) window.localStorage.removeItem(LETTERGROOTTE_SLEUTEL);
    else window.localStorage.setItem(LETTERGROOTTE_SLEUTEL, String(schaal));
  } catch {
    // Niet te bewaren: geldt dan alleen voor deze pagina.
  }
  window.dispatchEvent(new Event(GEWIJZIGD));
}

export interface Lettergrootte {
  /** De factor op de gewone maat (1 is gewoon). */
  schaal: number;
  kleiner: () => void;
  groter: () => void;
  kanKleiner: boolean;
  kanGroter: boolean;
}

/**
 * De lettergrootte van de editors. Bij de eerste render 1, zodat de HTML van
 * de build en de eerste render in de browser gelijk zijn; daarna de bewaarde
 * keuze. Een keuze in de ene editor (of in een ander tabblad van de browser)
 * geldt meteen in elke editor.
 */
export function useLettergrootte(): Lettergrootte {
  const [schaal, setSchaal] = useState(1);
  useEffect(() => {
    const lees = () => setSchaal(leesSchaal());
    lees();
    const opslag = (e: StorageEvent) => {
      if (e.key === LETTERGROOTTE_SLEUTEL || e.key === null) lees();
    };
    window.addEventListener(GEWIJZIGD, lees);
    window.addEventListener('storage', opslag);
    return () => {
      window.removeEventListener(GEWIJZIGD, lees);
      window.removeEventListener('storage', opslag);
    };
  }, []);
  return {
    schaal,
    kleiner: () => zetSchaal(stap(schaal, -1)),
    groter: () => zetSchaal(stap(schaal, 1)),
    kanKleiner: schaal > STAPPEN[0],
    kanGroter: schaal < STAPPEN[STAPPEN.length - 1],
  };
}
