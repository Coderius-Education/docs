/**
 * Het stuk na de # in een adres, of een lege tekst. Een adres met een los
 * procentteken (#50%) is geen geldige codering: decodeURIComponent gooit daar,
 * en dan viel de hele pagina om.
 */
export function ankerVan(hash: string): string {
  const kaal = hash.replace(/^#/, '');
  try {
    return decodeURIComponent(kaal);
  } catch {
    return kaal;
  }
}
