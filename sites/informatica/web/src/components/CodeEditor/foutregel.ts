import type { Fout } from '@coderius/shared/components/FoutMelding';

// De regel van een fout licht op in de editor van het tabblad met dat
// bestand, zoals in de Python-editor en de IDE. Alleen zolang de code van dat
// bestand niet veranderde sinds de fout: daarna klopt het nummer misschien
// niet meer. De melding boven het veld blijft staan.

export type Tab = 'html' | 'css' | 'javascript';

/** Het bestand van elk tabblad, zoals foutVan het noemt. */
export const BESTAND_VAN_TAB: Readonly<Record<Tab, string>> = {
  html: 'index.html',
  css: 'style.css',
  javascript: 'script.js',
};

/**
 * De regel die in dit tabblad oplicht, of undefined.
 *
 * @param codeBijFout de code van dit bestand toen de fout kwam
 */
export function regelInTab(
  fout: Fout | null,
  tab: Tab,
  code: string,
  codeBijFout: string | undefined,
): number | undefined {
  if (!fout?.regel || fout.bestand !== BESTAND_VAN_TAB[tab]) return undefined;
  return codeBijFout === code ? fout.regel : undefined;
}
