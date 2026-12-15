import { SITES_BY_ID } from '@coderius/shared/sites';

// De IDE draait tot legacyLiveUntil ook nog op zijn oude subdomein
// (ide.coderius.nl/ide/), waar de spelerpagina van play niet staat. Een pad
// op de eigen host (/play/speler) kwam daar uit op informatica.coderius.nl,
// en dan stuurde de editor zijn berichten naar ide.coderius.nl: "Failed to
// execute 'postMessage' … does not match the recipient window's origin".
// Op het oude subdomein krijgt de speler daarom het volle adres op de
// vak-host. Zoals oudeOrigin in Overzetten: ide.<domein> hoort bij
// informatica.<domein>, met hetzelfde protocol en dezelfde poort.

const PAD = `/${SITES_BY_ID.play.path}/speler`;
const OUD = new URL(SITES_BY_ID.ide.legacyUrl ?? 'https://ide.invalid').hostname.split('.')[0];
const VAK = new URL(SITES_BY_ID.play.url).hostname.split('.')[0];

/** Waar de spelerpagina staat, gezien vanaf een pagina van de IDE met deze origin. */
export function spelerAdres(paginaOrigin: string): string {
  let u: URL;
  try {
    u = new URL(paginaOrigin);
  } catch {
    return PAD;
  }
  if (!u.hostname.startsWith(`${OUD}.`)) return PAD;
  const domein = u.hostname.slice(OUD.length + 1);
  const poort = u.port ? `:${u.port}` : '';
  return `${u.protocol}//${VAK}.${domein}${poort}${PAD}`;
}
