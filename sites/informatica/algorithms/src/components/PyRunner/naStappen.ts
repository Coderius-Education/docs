// Wat het veld laat zien als de leerling Stap voor stap sluit.

import type { Opname } from '@coderius/python-runner/PyodideProvider';

/**
 * De uitvoer na het sluiten van Stap voor stap: wat de opname printte, en de
 * fout of het afkappen. Eerst stond er na Sluiten alleen "Klaar", in een leeg
 * vak: dat las als "het programma printte niets".
 */
export function naStappen(opname: Opname): {
  stdout: string;
  errorMsg: string;
  statusMsg: string;
  /** Voor de melding boven het veld: de fout van Python, als die er was. */
  fout: { tekst: string; soort: string; regel: number | null } | null;
} {
  // Een fout zonder bericht (`assert x == 3`, `raise ValueError`) is alleen
  // zijn naam, zoals na Voer uit: eerst stond er "AssertionError: ", met een
  // dubbele punt en niets erachter.
  const tekst = opname.fout
    ? opname.fout.bericht
      ? `${opname.fout.soort}: ${opname.fout.bericht}`
      : opname.fout.soort
    : '';
  const fout = opname.fout
    ? `${opname.fout.regel ? `Fout op regel ${opname.fout.regel}\n` : ''}${tekst}`
    : '';
  // 'Fout' is geen fout van Python: dan liep het opnemen zelf mis. En een
  // programma dat zichzelf stopt, heeft geen fout gemaakt.
  const vanPython =
    opname.fout && opname.fout.soort !== 'Fout' && opname.fout.soort !== 'SystemExit';
  return {
    fout:
      opname.fout && vanPython
        ? {
            tekst,
            soort: opname.fout.soort,
            regel: opname.fout.regel,
          }
        : null,
    stdout: opname.uitvoer,
    errorMsg: fout,
    statusMsg: opname.afgekapt
      ? 'Gestopt na de stappen die Stap voor stap opneemt'
      : fout
        ? 'Er ging iets mis'
        : 'Klaar',
  };
}
