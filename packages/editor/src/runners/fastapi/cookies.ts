import type { Verzoek } from './verzoek';

// De cookies van de app, zoals een browser ze bewaart. De pagina staat in een
// zandbak zonder eigen adres en het paneel stuurt zijn verzoeken zelf: zonder
// deze pot kwam een cookie uit Set-Cookie nooit terug bij de app, en bleef de
// leerling na het inloggen "niet ingelogd".

interface Cookie {
  waarde: string;
  /** Een cookie met HttpOnly ziet een script in de pagina niet, en mag het niet overschrijven. */
  httpOnly: boolean;
  /** Wanneer hij verloopt (ms sinds 1970), of null: tot de browser sluit. */
  tot: number | null;
}

/** De cookies bij hun naam. Een pot per project: een ander project begint leeg. */
export type Pot = Map<string, Cookie>;

/**
 * Verwerkt de Set-Cookie-headers van een antwoord, of wat een script met
 * document.cookie zet (`vanScript`), zoals Chromium:
 * - een cookie die verlopen is (Max-Age=0, of Expires in het verleden: zo
 *   verwijdert delete_cookie hem) gaat uit de pot; Max-Age gaat voor Expires;
 * - een cookie met een latere verlooptijd verloopt ook echt;
 * - `SameSite=None` zonder `Secure` gooit de browser weg;
 * - een script kan geen HttpOnly-cookie zetten, en een bestaande niet
 *   overschrijven of weghalen.
 * Path en Domain tellen niet: er is één app.
 */
export function bewaarCookies(
  pot: Pot,
  headers: readonly [string, string][],
  vanScript = false,
  nu = Date.now(),
): void {
  for (const [naam, tekst] of headers) {
    if (naam.toLowerCase() !== 'set-cookie') continue;
    const [paar, ...kenmerken] = tekst.split(';');
    const is = paar.indexOf('=');
    if (is < 1) continue;
    const sleutel = paar.slice(0, is).trim();
    let httpOnly = false;
    let secure = false;
    let sameSite = '';
    let maxAge: number | null = null;
    let expires: number | null = null;
    for (const kenmerk of kenmerken) {
      const k = kenmerk.trim();
      const soort = k.split('=')[0].trim().toLowerCase();
      const w = k.slice(k.indexOf('=') + 1).trim();
      if (soort === 'httponly') httpOnly = true;
      if (soort === 'secure') secure = true;
      if (soort === 'samesite') sameSite = w.toLowerCase();
      if (soort === 'max-age' && k.includes('=') && !Number.isNaN(Number(w))) maxAge = Number(w);
      if (soort === 'expires') {
        const t = Date.parse(w);
        if (!Number.isNaN(t)) expires = t;
      }
    }
    if (sameSite === 'none' && !secure) continue;
    if (vanScript && (httpOnly || pot.get(sleutel)?.httpOnly)) continue;
    const tot = maxAge !== null ? nu + maxAge * 1000 : expires;
    if (tot !== null && tot <= nu) pot.delete(sleutel);
    else pot.set(sleutel, { waarde: paar.slice(is + 1).trim(), httpOnly, tot });
  }
}

/** Haalt wat verlopen is uit de pot. */
function ruimOp(pot: Pot, nu: number): void {
  for (const [naam, cookie] of pot) {
    if (cookie.tot !== null && cookie.tot <= nu) pot.delete(naam);
  }
}

/** De namen van de HttpOnly-cookies: een script in de pagina mag die niet aanraken. */
export function httpOnlyNamen(pot: Pot): string[] {
  return [...pot].filter(([, cookie]) => cookie.httpOnly).map(([naam]) => naam);
}

/** De header Cookie voor een verzoek, of null als de pot leeg is. */
export function cookieHeader(pot: Pot, voorScript = false, nu = Date.now()): string | null {
  ruimOp(pot, nu);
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
