import { SITES_BY_ID } from '@coderius/shared/sites';

// Het adres van de Online Editor op de host van het vak (/ide/), zodat de link
// ook in een preview naar de editor van die preview gaat.
const IDE = new URL(SITES_BY_ID.ide.url).pathname;

/** Het project in de metastring van een codeblok (src/editorlink/remark.ts). */
export const LINK = /(?:^|\s)ide=(#project=\S+)/;

/** Het adres van de editor uit de metastring, of null. */
export function editorAdres(metastring: string | undefined): string | null {
  const m = metastring ? LINK.exec(metastring) : null;
  return m ? `${IDE}${m[1]}` : null;
}
