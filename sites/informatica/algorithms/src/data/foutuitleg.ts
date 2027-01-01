import { foutUitlegPython } from '@coderius/python-runner/foutuitleg';
// sites.js is CommonJS; named imports werken via de bundler-interop.
import { routeUrl } from '@coderius/shared/sites';

/**
 * Waar een foutmelding in deze cursus wordt uitgelegd: de pagina Er gaat iets
 * mis van de python-cursus. Algoritmes heeft geen eigen pagina en leert
 * dezelfde taal. Het veld (PyRunner) zet bij een fout een melding boven het
 * veld die ernaartoe linkt; het adres komt uit de registry, niet uit een
 * vaste URL. De links staan niet in de HTML van de build, dus `cross-links`
 * ziet ze niet: `foutuitleg.test.ts` eist dat de pagina er is, en die van de
 * python-cursus dat elke kop bestaat.
 */
export const HULP_VAN_PYTHON = routeUrl('python', '/hulp');

export const FOUT_UITLEG = foutUitlegPython(HULP_VAN_PYTHON);
