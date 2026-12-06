/**
 * Waar de uitleg van een soort fout staat: de pagina "Ik krijg een
 * foutmelding" (src/pages/er_gaat_iets_mis.md), met per soort een
 * uitklapblok. De melding boven het veld (FoutMelding.jsx) linkt ernaartoe;
 * `FoutMelding.test.tsx` eist dat elk blok bestaat en over die soort gaat.
 */
export const PAGINA = '/er_gaat_iets_mis';

/** Het blok dat uitlegt hoe je een foutmelding leest: de soort en de regel. */
export const LEZEN = 'foutmelding-lezen';

/** Per soort fout het id van zijn uitklapblok op de pagina. */
export const UITLEG = {
  IndentationError: 'indentationerror',
  // Tabs en spaties door elkaar: Python noemt het anders, de oorzaak en de
  // oplossing zijn die van de inspringing.
  TabError: 'indentationerror',
  NameError: 'nameerror',
  SyntaxError: 'syntaxerror',
  TypeError: 'typeerror',
  AttributeError: 'attributeerror',
  ModuleNotFoundError: 'modulenotfounderror',
  UnboundLocalError: 'unboundlocalerror',
  FileNotFoundError: 'filenotfounderror',
};

/** Voor een soort zonder eigen blok: de lijst met fouten die vaak voorkomen. */
export const VEELGEMAAKT = '/docs/veelgemaakte-fouten';
