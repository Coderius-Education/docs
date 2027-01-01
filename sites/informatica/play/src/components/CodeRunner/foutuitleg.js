/**
 * Waar de uitleg van een soort fout staat: de pagina "Ik krijg een
 * foutmelding" (src/pages/er_gaat_iets_mis.md), met per soort een
 * uitklapblok. De melding boven het veld (FoutMelding.jsx) linkt ernaartoe;
 * `FoutMelding.test.tsx` eist dat elk blok bestaat en over die soort gaat.
 * De lijst zelf staat in @coderius/shared, want de Online Editor linkt vanaf
 * een project met play naar dezelfde pagina.
 */
export {
  PLAY_LEZEN as LEZEN,
  PLAY_PAGINA as PAGINA,
  PLAY_SOORTEN as UITLEG,
  PLAY_VEELGEMAAKT as VEELGEMAAKT,
} from '@coderius/shared/components/FoutMelding/uitleg';
