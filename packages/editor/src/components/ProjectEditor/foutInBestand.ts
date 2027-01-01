import type { Fout } from '@coderius/shared/components/FoutMelding';

/**
 * De fout voor de editor van het bestand dat open staat: de regel en de
 * tekst, als de fout in dat bestand zit. De melding boven de code noemt het
 * bestand ("Fout op regel 7 van tictactoe.py"); in een ander bestand licht er
 * niets op.
 */
export function foutInBestand(
  fout: Fout | null,
  open: string | null,
): { regel: number; tekst: string } | null {
  if (!fout?.regel || !open || fout.bestand !== open) return null;
  return { regel: fout.regel, tekst: fout.tekst };
}
