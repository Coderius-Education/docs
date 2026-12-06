import type { FoutUitleg } from '@coderius/shared/components/FoutMelding';

/**
 * Waar de python-cursus zijn foutmeldingen uitlegt: de pagina Er gaat iets
 * mis (`src/pages/hulp.mdx`), met per soort fout een kop. Het oefenveld en de
 * Playground zetten bij een fout een melding boven het veld die ernaartoe
 * linkt (packages/shared/components/FoutMelding). De links staan niet in de
 * HTML van de build, dus de linkcontrole ziet ze niet: `foutuitleg.test.ts`
 * legt deze lijst naast de koppen van de pagina, in beide richtingen.
 */
export const HULP = '/hulp';

/** De soorten fout met een eigen kop op de pagina: de naam is ook het anker. */
export const SOORTEN = [
  'SyntaxError',
  'IndentationError',
  'NameError',
  'TypeError',
  'ValueError',
  'ZeroDivisionError',
  'IndexError',
  'KeyError',
] as const;

export const FOUT_UITLEG: FoutUitleg = {
  soorten: {
    ...Object.fromEntries(SOORTEN.map((soort) => [soort, `${HULP}#${soort.toLowerCase()}`])),
    // Tabs en spaties door elkaar: Python noemt het anders, de oorzaak en de
    // oplossing zijn die van de inspringing.
    TabError: `${HULP}#indentationerror`,
  },
  lezen: { to: `${HULP}#hoe-los-je-zelf-een-fout-op`, label: 'Zo los je zelf een fout op' },
  anders: { to: `${HULP}#foutmeldingen`, label: 'Fouten die vaak voorkomen' },
};
