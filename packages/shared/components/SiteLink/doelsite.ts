import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
// sites.js is CommonJS; named imports werken via de bundler-interop.
import { SITES_BY_ID, type Site, siteByUrl } from '../../sites';

/** De cursus waar deze pagina bij hoort, of undefined (een kale vak-host). */
export function useHuidigeSite(): Site | undefined {
  const { siteConfig } = useDocusaurusContext();
  // De cursus staat onder een pad van de vak-host: url + baseUrl wijst hem aan.
  return siteByUrl(siteConfig.url + siteConfig.baseUrl);
}

/** De andere cursus waar een link naartoe gaat; undefined binnen de eigen cursus. */
export function useAndereSite(id?: string): Site | undefined {
  const huidige = useHuidigeSite();
  const doel = id ? SITES_BY_ID[id] : undefined;
  return doel && doel.id !== huidige?.id ? doel : undefined;
}
