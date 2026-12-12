import type { Fout } from '@coderius/shared/components/FoutMelding';
import { useEffect, useRef, useState } from 'react';

// Een website-project draait live mee met het typen (autoRun): 600 ms na de
// laatste toets draait de code opnieuw, en halve code is dan telkens een
// fout. De web-cursus geeft zo'n veld daarom geen melding boven de code. In
// de editor komt hij wel, maar pas als de fout er na een pauze nog is: twee
// seconden zonder typen. Een run zonder fout haalt hem weg (useRunSession
// begint elke run zonder fout). Een project zonder autoRun toont de melding
// meteen, en houdt hem terwijl de leerling typt.

/** Hoe lang de leerling niet typt voordat de melding van een live project komt. */
export const WACHT_NA_TYPEN_MS = 2000;

/**
 * Hoe lang de melding nog moet wachten, of 0 als hij er mag staan. Null: er
 * is geen melding.
 */
export function wachtOpMelding(
  fout: Fout | null,
  live: boolean,
  sindsTypen: number,
): number | null {
  if (!fout) return null;
  if (!live) return 0;
  return Math.max(0, WACHT_NA_TYPEN_MS - sindsTypen);
}

/** De fout die de melding nu toont, met de pauze voor een live project. */
export function useFoutNaPauze(fout: Fout | null, live: boolean, files: unknown): Fout | null {
  const laatsteWijziging = useRef(Date.now());
  const vorige = useRef(files);
  const [, setTik] = useState(0);
  // Een andere stand van de bestanden is typen. In de render zelf en niet in
  // een effect: anders zag de eerste toets na een pauze de oude tijd, en bleef
  // de melding staan terwijl de leerling typte.
  if (vorige.current !== files) {
    vorige.current = files;
    laatsteWijziging.current = Date.now();
  }
  const wacht = wachtOpMelding(fout, live, Date.now() - laatsteWijziging.current);
  useEffect(() => {
    if (!wacht) return;
    const timer = window.setTimeout(() => setTik((n) => n + 1), wacht);
    return () => window.clearTimeout(timer);
  }, [wacht]);
  return wacht === 0 ? fout : null;
}
