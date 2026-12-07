import type { FoutUitleg } from '@coderius/shared/components/FoutMelding';

// Waar de melding boven het oefenveld naar linkt bij een fout: de pagina
// Er gaat iets mis (src/pages/hulp.mdx). Elke soort hieronder heeft daar een
// kop met een vast id; foutuitleg.test.ts legt de lijst naast de pagina.

/** Het adres van de pagina. */
export const HULP = '/hulp';

/** De soorten fout met een eigen uitleg op de pagina. */
export const SOORTEN = ['SyntaxError', 'ReferenceError', 'TypeError'] as const;

export const FOUT_UITLEG: FoutUitleg = {
  soorten: Object.fromEntries(SOORTEN.map((soort) => [soort, `${HULP}#${soort.toLowerCase()}`])),
  lezen: { to: `${HULP}#hoe-los-je-zelf-een-fout-op`, label: 'Zo los je zelf een fout op' },
  anders: { to: `${HULP}#foutmeldingen`, label: 'Fouten die vaak voorkomen' },
};
