import type { Fout } from '@coderius/shared/components/FoutMelding';
import { useEffect, useRef, useState } from 'react';

// Een website-project draait live mee met het typen (autoRun): 600 ms na de
// laatste toets draait de code opnieuw, en halve code is dan telkens een
// fout. De web-cursus geeft zo'n veld daarom geen melding boven de code. In
// de editor komt hij wel, maar de melding verandert alleen na een pauze van
// twee seconden zonder typen: dan komt hij, wisselt hij, of gaat hij weg als
// de run geen fout gaf. Terwijl de leerling typt, blijft staan wat er stond:
// eerst ging hij bij de eerste toets weg en kwam hij na de pauze terug, en
// sprong de code bij elke pauze een balk op en neer. Een project zonder
// autoRun toont de melding meteen, en houdt hem terwijl de leerling typt (een
// nieuwe run begint zonder melding, useRunSession).

/** Hoe lang de leerling niet typt voordat de melding van een live project verandert. */
export const WACHT_NA_TYPEN_MS = 2000;

/**
 * Wat de melding toont, en hoe lang het nog duurt tot hij mag veranderen
 * (0: nu).
 *
 * @param fout de fout van de laatste run
 * @param getoond wat de melding nu toont
 * @param sindsTypen milliseconden sinds de laatste wijziging
 */
export function meldingNu(
  fout: Fout | null,
  getoond: Fout | null,
  live: boolean,
  sindsTypen: number,
): { toon: Fout | null; over: number } {
  if (!live || sindsTypen >= WACHT_NA_TYPEN_MS) return { toon: fout, over: 0 };
  return { toon: getoond, over: WACHT_NA_TYPEN_MS - sindsTypen };
}

/**
 * De fout die de melding nu toont, met de pauze voor een live project.
 * `project` is het project dat open staat: een ander project begint zonder
 * melding.
 */
export function useFoutNaPauze(
  fout: Fout | null,
  live: boolean,
  files: unknown,
  project: string | undefined,
): Fout | null {
  const laatsteWijziging = useRef(Date.now());
  const vorige = useRef(files);
  const vorigProject = useRef(project);
  const getoond = useRef<Fout | null>(null);
  const [, setTik] = useState(0);
  if (vorigProject.current !== project) {
    vorigProject.current = project;
    getoond.current = null;
  }
  // Een andere stand van de bestanden is typen. In de render zelf en niet in
  // een effect: anders zag de eerste toets na een pauze de oude tijd.
  if (vorige.current !== files) {
    vorige.current = files;
    laatsteWijziging.current = Date.now();
  }
  const { toon, over } = meldingNu(
    fout,
    getoond.current,
    live,
    Date.now() - laatsteWijziging.current,
  );
  getoond.current = toon;
  useEffect(() => {
    if (!over) return;
    const timer = window.setTimeout(() => setTik((n) => n + 1), over);
    return () => window.clearTimeout(timer);
  }, [over]);
  return toon;
}
