import { SOORTEN, foutUitlegPython } from '@coderius/python-runner/foutuitleg';

/**
 * Waar de python-cursus zijn foutmeldingen uitlegt: de pagina Er gaat iets
 * mis (`src/pages/hulp.mdx`), met per soort fout een kop. Het oefenveld en de
 * Playground zetten bij een fout een melding boven het veld die ernaartoe
 * linkt (packages/shared/components/FoutMelding). De lijst zelf staat in
 * `@coderius/python-runner/foutuitleg`, want de cursus algoritmes linkt naar
 * dezelfde pagina. De links staan niet in de HTML van de build, dus de
 * linkcontrole ziet ze niet: `foutuitleg.test.ts` legt de lijst naast de
 * koppen van de pagina, in beide richtingen.
 */
export const HULP = '/hulp';

export { SOORTEN };

export const FOUT_UITLEG = foutUitlegPython(HULP);
