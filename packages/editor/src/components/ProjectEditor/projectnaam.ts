/** De naam voor een nieuw project: met (2), (3) … als de naam al bestaat. */
export function vrijeNaam(naam: string, bezet: readonly string[]): string {
  if (!bezet.includes(naam)) return naam;
  const kaal = kaleNaam(naam);
  for (let i = 2; ; i++) {
    const kandidaat = `${kaal} (${i})`;
    if (!bezet.includes(kandidaat)) return kandidaat;
  }
}

/** De naam zonder het nummer dat vrijeNaam erachter zette. */
export const kaleNaam = (naam: string) => naam.replace(/ \(\d+\)$/, '');
