import { useEffect } from 'react';
import type { Runner } from '../../runners/types';

/** Zo lang wacht de browser hoogstens op een rustig moment, in ms. */
const UITERLIJK = 2000;

/**
 * Laadt de runner alvast als het project open staat en de code in beeld is
 * (Runner.laadVooraf). Tot nu toe begon dat bij de eerste klik op Uitvoeren, en
 * wachtte de leerling op een trage laptop een kwart minuut. Mislukt het, dan
 * zegt dit niets: de klik op Uitvoeren probeert het opnieuw en meldt het.
 */
export function useLaadVooraf(runner: Runner | null, codeInBeeld: boolean): void {
  useEffect(() => {
    if (!runner?.laadVooraf || !codeInBeeld) return;
    const laad = () => {
      runner.init(() => {}).catch(() => {});
    };
    // Safari kent requestIdleCallback niet.
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(laad, 300);
      return () => window.clearTimeout(timer);
    }
    const nr = window.requestIdleCallback(laad, { timeout: UITERLIJK });
    return () => window.cancelIdleCallback(nr);
  }, [runner, codeInBeeld]);
}
