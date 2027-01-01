import { type Zippable, zipSync } from 'fflate';
import { inhoudNaarBytes, isDataUrl, isTekstbestand } from '../../vfs/bestanden';
import type { Project } from '../../vfs/types';
import { isValidPath } from './paths';

// Een project staat alleen in de IndexedDB van deze browser. De zip is de weg
// naar buiten: een reservekopie, inleveren bij de docent, of verder werken in
// een echte editor. Hij is plat (geen hoofdmap eromheen), zodat hij ook
// meteen past in de website-checker, die een zip op dezelfde manier leest.
//
// Wat voor project het is en welk bestand Uitvoeren start, staat niet in de
// bestanden. Dat gaat mee als het commentaar van de zip: geen extra bestand dat
// een docent of een nakijker ziet, en de editor leest het bij het openen
// (uitZip.ts). Pakt iemand de map uit en zipt hij hem opnieuw, dan is het weg,
// en kijkt de editor naar de bestanden zelf.

export const ZIP_MERK = 'coderius-project:';
/** Het commentaar van een zip is hooguit 65.535 tekens. */
const MAX_COMMENTAAR = 60_000;

export type ZipProject = Pick<Project, 'files' | 'folders' | 'name' | 'runnerId' | 'entry'>;

function commentaarVan(project: ZipProject): string {
  const { name: naam, runnerId, entry } = project;
  // Een bestand dat de leerling in de editor typte, maar dat niet aan zijn naam
  // als tekst te herkennen is (logo.svg, .env): dat komt ook als tekst terug.
  const tekst = Object.keys(project.files).filter(
    (pad) => !isTekstbestand(pad) && !isDataUrl(project.files[pad]),
  );
  const schrijf = (data: object) =>
    ZIP_MERK +
    // Alleen ASCII: een zip zegt niet in welke codering zijn commentaar staat.
    JSON.stringify(data).replace(
      /[^\x20-\x7e]/g,
      (t) => `\\u${t.charCodeAt(0).toString(16).padStart(4, '0')}`,
    );
  const heel = schrijf({ naam, runnerId, entry, tekst });
  return heel.length <= MAX_COMMENTAAR ? heel : schrijf({ naam, runnerId, entry });
}

/** Zet commentaar achter een zip zonder commentaar: de laatste twee bytes zijn de lengte. */
function metCommentaar(zip: Uint8Array, commentaar: string): Uint8Array {
  const tekst = new TextEncoder().encode(commentaar);
  const uit = new Uint8Array(zip.length + tekst.length);
  uit.set(zip);
  uit[zip.length - 2] = tekst.length & 0xff;
  uit[zip.length - 1] = tekst.length >> 8;
  uit.set(tekst, zip.length);
  return uit;
}

export function projectNaarZip(project: ZipProject): Uint8Array {
  const invoer: Zippable = {};
  // Een lege map bestaat in een zip alleen als entry `map/` zonder inhoud.
  // Mappen met bestanden erin ontstaan vanzelf uit de paden.
  for (const map of project.folders) {
    if (isValidPath(map)) invoer[`${map}/`] = new Uint8Array(0);
  }
  // Een project dat via /import binnenkwam kan paden hebben die de editor zelf
  // nooit zou maken; `../` in een zip schrijft bij uitpakken buiten de map.
  for (const [pad, inhoud] of Object.entries(project.files)) {
    // Een geüploade afbeelding staat als data:-URL in het project; in de zip
    // hoort het echte bestand.
    if (isValidPath(pad)) invoer[pad] = inhoudNaarBytes(inhoud);
  }
  return metCommentaar(zipSync(invoer), commentaarVan(project));
}

// De projectnaam is vrije tekst ("Mijn site: v2?"), een bestandsnaam niet:
// Windows weigert onder meer : ? en ", en een naam van alleen punten.
export function zipBestandsnaam(naam: string): string {
  const schoon = naam
    .normalize('NFC')
    // biome-ignore lint/suspicious/noControlCharactersInRegex: stuurtekens horen niet in een bestandsnaam.
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  return `${schoon || 'project'}.zip`;
}
