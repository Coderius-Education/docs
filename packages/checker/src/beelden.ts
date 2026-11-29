import type { CheckerConfig } from './types';

// Beelden van het werk (issue 239): schermafbeeldingen en een korte video die
// laten zien dat de game, de site of de app draait. Dat staat niet in de code,
// en de docent draait het werk zelden zelf. Eerst alleen voor Godot; nu deelt
// elke nakijker met een upload dezelfde regel, zodat ook de uitleg op de
// uploadpagina (BeeldenUitleg) overal dezelfde is.
//
// Een plaatje in een project is meestal van het project zelf: een sprite, een
// plaatje op de site. Alleen een schermafbeelding telt dus als beeld: in een
// map `screenshots` (of `schermafbeeldingen`, of `Captures` van de Xbox Game
// Bar), of met de naam die het systeem hem geeft.

const SCHERM_MAP = /(?:^|\/)(?:screenshots?|schermafbeeldingen?|captures)\//i;
// Het woord, en dan een spatie, een punt of een nummer: "Screenshot (12).png",
// "Screenshot_20261125-101523.png" (Android), "Schermafdruk van …" (Linux).
// Een sprite als `screenshot_knop.png` of `screenshots_bg.png` niet.
const SCHERM_NAAM =
  /(?:^|\/)(?:screenshot|screen shot|schermafbeelding|schermafdruk|schermopname)(?:[\s.]|[_-]?\d)[^/]*$/i;
// De Xbox Game Bar noemt een schermafbeelding naar het venster, met datum en
// tijd: "Godot Engine 25-11-2026 10_15_23.png" (of 2026-11-25 10_15_23).
const GAME_BAR =
  /(?:\d{1,2}[-.]\d{1,2}[-.]\d{4}|\d{4}-\d{2}-\d{2}) \d{1,2}[_-]\d{2}[_-]\d{2}\.\w+$/;
// Een opname van het scherm heet naar wat hem maakte: het Knipprogramma en
// macOS ("Schermopname 2026-11-25 om 10.15.23.mov"), of in het Engels.
const OPNAME_NAAM =
  /(?:^|\/)(?:schermopname|screen recording|screen capture)(?:[\s.]|[_-]?\d)[^/]*$/i;

/** De soorten video die een browser afspeelt, en die de bestandskiezer toelaat. */
export const VIDEO_EXT = /\.(?:mp4|m4v|mov|webm)$/i;
export const BEELDEN_ACCEPT = '.mp4,.m4v,.mov,.webm';

/** Is dit een schermafbeelding van het werk, en geen plaatje van het project zelf? */
export function isSchermafbeelding(path: string): boolean {
  return SCHERM_MAP.test(path) || SCHERM_NAAM.test(path) || GAME_BAR.test(path);
}

/**
 * Is dit een opname van het werk? In Godot en robotica is elke video een
 * opname (`videoAltijd`): Godot speelt zelf alleen .ogv af, en een robot heeft
 * geen video's. In play en web kan een video bij het project horen
 * (`play.new_video`, een `<video>` op de site); daar telt hij alleen in de map
 * `screenshots` of met de naam van een schermopname.
 */
export function isOpname(path: string, videoAltijd = false): boolean {
  if (!VIDEO_EXT.test(path)) return false;
  return videoAltijd || SCHERM_MAP.test(path) || OPNAME_NAAM.test(path) || GAME_BAR.test(path);
}

/** De soorten in het bestandsoverzicht. */
export const BEELD_SOORTEN = [
  { id: 'schermafbeelding', label: 'Schermafbeeldingen' },
  { id: 'opname', label: 'Opnames' },
] as const;

/**
 * De soort van een bestand als beeld van het werk, of null. `isPlaatje` zegt
 * of het een plaatje is (elke cursus kent zijn eigen extensies).
 */
export function beeldSoort(
  path: string,
  { isPlaatje, videoAltijd = false }: { isPlaatje: boolean; videoAltijd?: boolean },
): 'schermafbeelding' | 'opname' | null {
  if (isOpname(path, videoAltijd)) return 'opname';
  if (isPlaatje && isSchermafbeelding(path)) return 'schermafbeelding';
  return null;
}

/**
 * De instellingen van de strip voor een cursus met schermafbeeldingen. `titel`
 * is de kop in het rapport, `kop` de kop op de uploadpagina waar de uitleg
 * staat (de leerling zonder beelden wordt erheen gestuurd).
 */
export function beeldenConfig({
  titel,
  kop,
}: {
  titel: string;
  kop: string;
}): Pick<
  CheckerConfig,
  'videoKinds' | 'beeldenTitel' | 'beeldNamen' | 'beeldenLeeg' | 'beeldenVoorLeerling'
> {
  return {
    videoKinds: ['opname'],
    beeldenTitel: titel,
    beeldNamen: ['schermafbeelding', 'schermafbeeldingen'],
    beeldenVoorLeerling: true,
    beeldenLeeg: {
      docent: 'Geen schermafbeeldingen of video in de upload.',
      leerling: `Je hebt geen schermafbeeldingen of video meegestuurd. Dat hoeft niet, tenzij je docent erom vraagt: zie ${kop} op deze pagina.`,
    },
  };
}
