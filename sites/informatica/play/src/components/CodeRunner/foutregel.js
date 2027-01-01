/**
 * De regel van een fout in de editor van play, zolang de code niet veranderde
 * sinds die fout: dan klopt het nummer misschien niet meer (de melding boven
 * het veld blijft). Een nieuwe run begint zonder fout (de console gaat leeg),
 * dus een fout die terugkomt is een nieuwe, ook op dezelfde regel.
 *
 * @param {{ regel?: number | null } | null | undefined} fout
 * @param {string} code
 * @param {string | null} codeBijFout de code toen de fout kwam
 * @returns {number | undefined}
 */
export function foutRegelNu(fout, code, codeBijFout) {
  if (!fout?.regel) return undefined;
  return codeBijFout === code ? fout.regel : undefined;
}
