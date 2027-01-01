import { SITES_BY_ID } from '../sites';

// Docusaurus voor een componenttest: net genoeg om een gedeeld onderdeel te
// tonen. vitest.config.ts wijst de modules van Docusaurus die een test niet kan
// laden (ze hebben de bundler nodig) hierheen. De test kiest de cursus waarin
// het onderdeel staat met `zetCursus`.

const stand = { id: 'python', customFields: {} as Record<string, unknown> };

export function zetCursus(id: string, customFields: Record<string, unknown> = {}): void {
  if (!SITES_BY_ID[id]) throw new Error(`geen cursus ${id}`);
  stand.id = id;
  stand.customFields = customFields;
}

export default function useDocusaurusContext() {
  const site = SITES_BY_ID[stand.id];
  const adres = new URL(site.url);
  return {
    siteConfig: {
      title: site.label,
      tagline: site.description,
      url: adres.origin,
      baseUrl: `${adres.pathname.replace(/\/$/, '')}/`,
      customFields: { siteId: stand.id, ...stand.customFields },
    },
  };
}
