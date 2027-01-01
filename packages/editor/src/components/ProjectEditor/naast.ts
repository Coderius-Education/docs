import type { Runner } from '../../runners/types';

/**
 * Welk bestand de knop "Draai …" naast het programma draait: het open
 * bestand, als de runner dat kan (runFile), het een .py-bestand is en niet
 * het startbestand (dat draait Uitvoeren). Anders null: geen knop.
 */
export function naastBestand(
  runner: Pick<Runner, 'runFile'> | null,
  open: string | null,
  entry: string | undefined,
): string | null {
  if (!runner?.runFile || !open || !entry) return null;
  if (open === entry || !open.endsWith('.py')) return null;
  return open;
}
