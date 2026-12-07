import type { FoutUitleg } from '@coderius/shared/components/FoutMelding';

/**
 * Waar een foutmelding van Python wordt uitgelegd: de pagina Er gaat iets mis
 * van de python-cursus (`sites/informatica/python/src/pages/hulp.mdx`), met
 * per soort fout een kop. De python-cursus linkt er vanaf zijn eigen velden
 * naartoe, de cursus algoritmes vanaf de zijne: die heeft geen eigen pagina
 * en leert dezelfde taal. `foutuitleg.test.ts` van de python-cursus legt deze
 * lijst naast de koppen van de pagina, in beide richtingen.
 */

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

/**
 * De uitleg voor de melding boven een veld (FoutMelding).
 *
 * @param hulp Het adres van de pagina: `/hulp` binnen de python-cursus, het
 *   hele adres uit de registry vanaf een andere cursus.
 */
export function foutUitlegPython(hulp: string): FoutUitleg {
  return {
    soorten: {
      ...Object.fromEntries(SOORTEN.map((soort) => [soort, `${hulp}#${soort.toLowerCase()}`])),
      // Tabs en spaties door elkaar: Python noemt het anders, de oorzaak en
      // de oplossing zijn die van de inspringing.
      TabError: `${hulp}#indentationerror`,
    },
    lezen: { to: `${hulp}#hoe-los-je-zelf-een-fout-op`, label: 'Zo los je zelf een fout op' },
    anders: { to: `${hulp}#foutmeldingen`, label: 'Fouten die vaak voorkomen' },
  };
}
