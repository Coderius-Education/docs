import { WEB_SOORTEN, foutUitlegWeb } from '@coderius/shared/components/FoutMelding/uitleg';

// Waar de melding boven het oefenveld naar linkt bij een fout: de pagina
// Er gaat iets mis (src/pages/hulp.mdx). Elke soort hieronder heeft daar een
// kop met een vast id; foutuitleg.test.ts legt de lijst naast de pagina. De
// lijst zelf staat in @coderius/shared, want de Online Editor linkt vanaf een
// website-project naar dezelfde pagina.

/** Het adres van de pagina. */
export const HULP = '/hulp';

/** De soorten fout met een eigen uitleg op de pagina. */
export const SOORTEN = WEB_SOORTEN;

export const FOUT_UITLEG = foutUitlegWeb(HULP);
