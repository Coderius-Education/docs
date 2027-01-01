import { foutUitlegPython } from '@coderius/python-runner/foutuitleg';
import { foutUitlegPlay, foutUitlegWeb } from '@coderius/shared/components/FoutMelding/uitleg';
// sites.js is CommonJS; named imports werken via de bundler-interop.
import { routeUrl } from '@coderius/shared/sites';

// Waar de melding boven de editor naar linkt: de pagina van de cursus die de
// taal van het project leert. De IDE heeft geen eigen pagina met fouten; net
// als algoritmes linkt hij naar die van python, en voor een spel en een
// website naar die van play en web. De adressen komen uit de registry.

/** Python, FastAPI en MicroPython: de pagina Hulp van de python-cursus. */
export const UITLEG_PYTHON = foutUitlegPython(routeUrl('python', '/hulp'));

/** Een spel met play of pygame: de pagina Ik krijg een foutmelding van play. */
export const UITLEG_PLAY = foutUitlegPlay(routeUrl('play', '').replace(/\/$/, ''));

/** Een website: de pagina Hulp van de web-cursus. */
export const UITLEG_WEB = foutUitlegWeb(routeUrl('web', '/hulp'));
