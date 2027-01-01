import type { FoutUitleg } from './index';

/**
 * Waar web en play hun foutmeldingen uitleggen. De cursussen linken er vanaf
 * hun eigen velden naartoe, de Online Editor vanaf zijn projecten (een
 * website, een spel met play). Daarom staat de lijst hier en niet in de site.
 * Die van Python staat in `@coderius/python-runner/foutuitleg`.
 *
 * De links staan niet in de HTML van de build, dus de linkcontrole ziet ze
 * niet: `foutuitleg.test.ts` van web en `FoutMelding.test.tsx` van play leggen
 * de lijst naast hun pagina, in beide richtingen.
 */

/** De soorten fout met een eigen kop op de pagina Hulp van web: de naam is ook het anker. */
export const WEB_SOORTEN = ['SyntaxError', 'ReferenceError', 'TypeError'] as const;

/**
 * De uitleg van web.
 *
 * @param hulp Het adres van de pagina: `/hulp` binnen de web-cursus, het hele
 *   adres uit de registry vanaf een andere site.
 */
export function foutUitlegWeb(hulp: string): FoutUitleg {
  return {
    soorten: Object.fromEntries(
      WEB_SOORTEN.map((soort) => [soort, `${hulp}#${soort.toLowerCase()}`]),
    ),
    lezen: { to: `${hulp}#hoe-los-je-zelf-een-fout-op`, label: 'Zo los je zelf een fout op' },
    anders: { to: `${hulp}#foutmeldingen`, label: 'Fouten die vaak voorkomen' },
  };
}

/** De pagina "Ik krijg een foutmelding" van play (src/pages/er_gaat_iets_mis.md). */
export const PLAY_PAGINA = '/er_gaat_iets_mis';

/** Het blok op die pagina dat uitlegt hoe je een foutmelding leest. */
export const PLAY_LEZEN = 'foutmelding-lezen';

/** Per soort fout het id van zijn uitklapblok op de pagina van play. */
export const PLAY_SOORTEN: Readonly<Record<string, string>> = {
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
export const PLAY_VEELGEMAAKT = '/docs/veelgemaakte-fouten';

/**
 * De uitleg van play.
 *
 * @param basis Wat er vóór de paden van de cursus komt: niets binnen play,
 *   het adres van play uit de registry vanaf een andere site.
 */
export function foutUitlegPlay(basis = ''): FoutUitleg {
  return {
    soorten: Object.fromEntries(
      Object.entries(PLAY_SOORTEN).map(([soort, id]) => [soort, `${basis}${PLAY_PAGINA}#${id}`]),
    ),
    lezen: { to: `${basis}${PLAY_PAGINA}#${PLAY_LEZEN}`, label: 'Zo lees je een foutmelding' },
    anders: { to: `${basis}${PLAY_VEELGEMAAKT}`, label: 'Fouten die vaak voorkomen' },
  };
}
