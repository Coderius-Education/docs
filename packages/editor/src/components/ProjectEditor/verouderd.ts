/**
 * Of het project anders is dan bij de laatste run: een paneel zonder live
 * voorbeeld (de API van FastAPI) zegt dan dat de wijziging nog niet draait.
 * De inhoud telt, niet het object: elke toets maakt een nieuw `files`, en wie
 * een letter typte en hem weer weghaalde, heeft niets veranderd.
 */
export function isVerouderd(
  gedraaid: Readonly<Record<string, string>> | null,
  nu: Readonly<Record<string, string>> | null | undefined,
): boolean {
  if (!gedraaid || !nu) return false;
  if (gedraaid === nu) return false;
  const namen = Object.keys(nu);
  if (namen.length !== Object.keys(gedraaid).length) return true;
  return namen.some((naam) => gedraaid[naam] !== nu[naam]);
}
