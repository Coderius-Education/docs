import type { Verzoek } from './verzoek';

// De cookies van de app, zoals een browser ze bewaart. De pagina staat in een
// zandbak zonder eigen adres en het paneel stuurt zijn verzoeken zelf: zonder
// deze pot kwam een cookie uit Set-Cookie nooit terug bij de app, en bleef de
// leerling na het inloggen "niet ingelogd".

interface Cookie {
  waarde: string;
  /** Een cookie met HttpOnly ziet een script in de pagina niet. */
  httpOnly: boolean;
}

/** De cookies bij hun naam. Een pot per project: een ander project begint leeg. */
export type Pot = Map<string, Cookie>;

/**
 * Verwerkt de Set-Cookie-headers van een antwoord. Een cookie die verlopen
 * is (Max-Age=0, of Expires in het verleden: zo verwijdert delete_cookie hem)
 * gaat uit de pot. Path en Domain tellen niet: er is één app.
 */
export function bewaarCookies(pot: Pot, headers: readonly [string, string][]): void {
  for (const [naam, tekst] of headers) {
    if (naam.toLowerCase() !== 'set-cookie') continue;
    const [paar, ...kenmerken] = tekst.split(';');
    const is = paar.indexOf('=');
    if (is < 1) continue;
    const sleutel = paar.slice(0, is).trim();
    let verlopen = false;
    let httpOnly = false;
    for (const kenmerk of kenmerken) {
      const [k, w = ''] = kenmerk.trim().split('=');
      const soort = k.toLowerCase();
      if (soort === 'httponly') httpOnly = true;
      if (soort === 'max-age' && Number(w) <= 0) verlopen = true;
      if (soort === 'expires') {
        const tot = Date.parse(kenmerk.trim().slice('expires='.length));
        if (!Number.isNaN(tot) && tot <= Date.now()) verlopen = true;
      }
    }
    if (verlopen) pot.delete(sleutel);
    else pot.set(sleutel, { waarde: paar.slice(is + 1).trim(), httpOnly });
  }
}

/** De header Cookie voor een verzoek, of null als de pot leeg is. */
export function cookieHeader(pot: Pot, voorScript = false): string | null {
  const delen = [...pot]
    .filter(([, cookie]) => !voorScript || !cookie.httpOnly)
    .map(([naam, cookie]) => `${naam}=${cookie.waarde}`);
  return delen.length > 0 ? delen.join('; ') : null;
}

/** Het verzoek met de cookies erbij. Een Cookie-header die er al staat, blijft. */
export function metCookies(verzoek: Verzoek, pot: Pot): Verzoek {
  const cookie = cookieHeader(pot);
  if (!cookie || verzoek.headers?.some(([naam]) => naam.toLowerCase() === 'cookie')) {
    return verzoek;
  }
  return { ...verzoek, headers: [...(verzoek.headers ?? []), ['cookie', cookie]] };
}
