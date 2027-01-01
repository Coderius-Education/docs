import {
  BEELDEN_ACCEPT,
  BEELD_SOORTEN,
  beeldSoort,
  beeldenConfig,
} from '@coderius/checker/beelden';
import { leerdoelenNaarConfig } from '@coderius/checker/leerdoelen';
import type { CheckerConfig, ConceptDetect } from '@coderius/checker/types';
import { storageKey } from '@coderius/shared/opslag';
import leerdoelenJson from '../leerdoelen.json';

// De nakijker voor play-projecten. Wélke concepten tellen en op welk niveau
// staat in `src/leerdoelen.json`, met Niveau 1 en Niveau 2 als leerroute; hier
// staat alleen hóé je elk concept in de bestanden terugvindt (DETECTIE). Elk
// concept is een aanroep of een stukje Python uit de lesstof, dus regex op de
// broncode is betrouwbaar: anders dan bij robotica hoeft niets handmatig,
// want alles wat de leerling maakt staat in de code.
//
// De groepen heten naar de hoofdstukken (1 Vormen tot en met 10 Pygame-ce),
// de Python-concepten naar hun onderwerp. Op niveau 1 zijn de hoofdstukken 1
// tot en met 4 basis (distance_to en de fysica-instellingen gevorderd), tijd,
// opslaan en een startmenu met iets van UI (één rij) gevorderd, en levels
// expert; het bestand database.json en pygame-ce tellen daar niet mee. Op
// niveau 2 is alles uit 1 tot en met
// 6 basis; het startmenu, levels, een tweede module en een simpel spel in
// pygame-ce zijn gevorderd, en pymunk is expert. Gevorderd vraagt daar een
// gevorderd concept in twee van de hoofdstukken 7, 9 en 10
// (gevorderdInGroepen), niet in één zoals op niveau 1. Geluid en video
// (hoofdstuk 8) tellen op geen van beide niveaus mee, en clone() ook niet
// (december 2026: de docent haalde de rij uit de leerdoelen; les 3.4 leert
// het nog wel). De precieze indeling staat in src/leerdoelen.json.

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg']);
const VIDEO_EXT = new Set(['.mp4']);

function classify(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.py')) return 'py';
  if (lower.endsWith('.json')) return 'json';
  const dot = lower.lastIndexOf('.');
  const ext = dot === -1 ? '' : lower.slice(dot);
  // Een schermafbeelding of opname van het spel (issue 239), voor de docent.
  // Een video kan hier ook bij het spel horen (play.new_video): die telt alleen
  // in de map screenshots of met de naam van een schermopname.
  const beeld = beeldSoort(path, { isPlaatje: IMAGE_EXT.has(ext) });
  if (beeld) return beeld;
  if (IMAGE_EXT.has(ext)) return 'image';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  return 'other';
}

function todayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Kortere schrijfwijze: elk concept kijkt naar de Python-bestanden. */
function py(pattern: RegExp, minCount?: number) {
  return { type: 'regex' as const, pattern, in: ['py'], ...(minCount ? { minCount } : {}) };
}

// Een level opruimen: remove() op elke vorm in een lus (zo leert hoofdstuk 9
// het), of remove() in een functie of `if` over het level. Eén losse
// remove() is les 3.4 ("Verwijderen met remove"), en die telde eerst mee: de
// oplossing van opdracht 3.4.e kreeg zo op niveau 1 het voorstel expert.
// In de lus staat de remove() direct in het blok, niet achter een `if`: een
// kogel die iets raakt en verdwijnt, is geen level dat opruimt. Een regel past
// op één manier in het patroon, en het kijkt hooguit acht en veertig regels
// ver, zodat een groot bestand het niet laat vastlopen (issue 298).
const LEVEL_OPRUIMEN = new RegExp(
  [
    // for vorm in vormen: … vorm.remove(), of vormen[i].remove()
    String.raw`^[ \t]*for[ \t]+(?:\w+[ \t]*,[ \t]*)?(\w+)[ \t]+in\b[^\n]*:[ \t]*(?:\r?\n([ \t]+)(?:[^\n]*\n(?:\r?\n)*\2){0,8}?)?(?:\1|\w+\[\1\])\.remove[ \t]*\([ \t]*\)`,
    // def volgende_level(): … bal.remove(), of if level == 2: … bal.remove()
    String.raw`^([ \t]*)(?:(?:async[ \t]+)?def[ \t]+\w*(?:[Ll]evel|[Nn]iveau|[Oo]pruim)\w*[ \t]*\(|(?:el)?if\b(?=[^\n]*(?:level|niveau)))[^\n]*\n(?:\r?\n|\3[ \t][^\n]*\n){0,40}?\3[ \t][^\n]*?\.remove[ \t]*\([ \t]*\)`,
  ].join('|'),
  'gm',
);

const DETECTIE: Record<string, ConceptDetect> = {
  // Aan het begin van een regel, anders telt `color="red"` in een aanroep
  // ook mee en heeft élk programma dit concept.
  'py-variabele': py(/^[ \t]*\w+\s*=\s*[^=\n]/gm),
  // Een f-string met een waarde erin: f"Score: {score}".
  'py-fstring': py(/\bf["'][^"'\n]*\{/g),
  'py-vergelijken': py(/[=!<>]=|(?<!<)>(?!=)|(?<!>)<(?!=)/g),
  // Aan het begin van een regel: ook `if(score > 3):`, en niet het woord "if"
  // in een tekst.
  'py-if': py(/^[ \t]*if\b/gm),
  // elif aan het begin van een regel, of and/or in een if of while.
  'py-elif-and-or': py(/^[ \t]*elif\b|^[ \t]*(if|elif|while)\b[^\n]*\b(and|or)\b/gm),
  'py-functie': py(/^[ \t]*(async\s+)?def\s+\w+/gm),
  'py-global': py(/^[ \t]*global\s+\w+/gm),
  'py-lijst': py(/=\s*\[|\.append\s*\(/g),
  'py-for': py(/^[ \t]*for\s+\w+(?:\s*,\s*\w+)*\s+in\b/gm),
  // Ook een dictionary in een lijst, zoals 9.1 hem leert:
  // levels = [{'snelheid': 100}, …]; daar staat geen = { voor.
  'py-dict': py(/=\s*\{|\{\s*['"][^'"\n]*['"]\s*:|\.get\s*\(\s*['"]/g),
  // Een tweede module naast play, zoals time of random. Pygame en pymunk
  // tellen niet: die horen bij hoofdstuk 10, en zo gaf elk spel in
  // pygame-ce op niveau 2 ook Python op gevorderd.
  // Ook als hij achter een komma staat: `import play, random`.
  'py-import-extra': py(
    /^[ \t]*(?:from[ \t]+|import[ \t]+(?:[\w.]+(?:[ \t]+as[ \t]+\w+)?[ \t]*,[ \t]*)*?)(?!(?:play|pygame|pymunk)\b)\w+/gm,
  ),
  'play-circle': py(/\bplay\.new_circle\s*\(/g),
  'play-box': py(/\bplay\.new_box\s*\(/g),
  'play-text': py(/\bplay\.new_text\s*\(/g),
  'play-backdrop': py(/\bplay\.set_backdrop\w*\s*\(/g),
  // Ook `bal.x += 10`, en niet de vergelijking `bal.x == 10`.
  'play-vorm-aanpassen': py(
    /[\w\])]\.(color|radius|words|size|angle|transparency|x|y)\s*[-+*/]?=(?!=)/g,
  ),
  'play-physics': py(/\.start_physics\s*\(/g),
  'play-physics-type': py(/\b(can_move|obeys_gravity|stable)\s*=/g),
  'play-physics-eigenschap': py(/\b(bounciness|mass|sensor)\s*=/g),
  'play-hide-show': py(/\.(hide|show)\s*\(/g),
  'play-random': py(/\bplay\.random_\w+\s*\(/g),
  'play-distance': py(/\.distance_to\s*\(/g),
  'play-key': py(/@play\.(when|while)_(any_)?key_\w+|\bplay\.key_is_pressed\s*\(/g),
  'play-mouse': py(/@play\.(when|while)_mouse\w*|\bplay\.mouse\b/g),
  'play-clicked': py(/@\w+\.when_clicked\b/g),
  'play-touching': py(/@\w+\.when(_stopped)?_touching\w*|\.is_touching\s*\(/g),
  'play-wall': py(/when_touching_wall|WallSide/g),
  'play-timer': py(/await\s+play\.timer\s*\(/g),
  'play-repeat': py(/@play\.repeat_forever\b/g),
  'play-database': py(/\bplay\.new_database\s*\(/g),
  'play-data': py(/\.(set|get)_data\s*\(/g),
  'play-database-bestand': { type: 'path', pattern: /(^|\/)database\.json$/i },
  // Niveau 1: een startmenu met iets van UI, welk element maakt niet uit. Of
  // het echt een startmenu is, ziet een regex niet; het rapport noemt welke
  // elementen erin zitten. Op niveau 2 telt elk element apart.
  'play-menu-ui': {
    type: 'regex',
    pattern:
      /\bplay\.new_(?:(?<d0>button)|(?<d1>slider|checkbox)|(?<d2>dropdown|radio_group|radio_button)|(?<d3>text_input)|(?<d4>progress_bar|tooltip))\s*\(/g,
    in: ['py'],
    delen: [
      'knop',
      'schuifbalk of vinkje',
      'uitklapmenu of keuzerondjes',
      'invoerveld',
      'voortgangsbalk of zweeftekst',
    ],
  },
  // Een lijst die levels heet, of een lijst onder een andere naam waar het
  // spel met het level in opzoekt: `snelheden[level]`, het eerste voorbeeld
  // van 9.1.
  'play-level-instellingen': py(
    /\b(levels?|niveaus?)\s*=\s*[[{]|\w\[\s*\w*(level|niveau)\w*\s*(-\s*1\s*)?\]/gi,
  ),
  'play-level-opruimen': py(LEVEL_OPRUIMEN),
  // Niet `scherm`: `def game_over_scherm()` met één tekst gaf op niveau 1
  // expert. En niet de functie die alleen hoort wat de speler koos
  // (`niveau_gekozen` in 7.3).
  'play-level-bouwen': py(
    /^[ \t]*(?:async[ \t]+)?def[ \t]+(?!\w*(?:gekozen|kies|kiez))\w*(level|niveau)\w*\s*\(/gim,
  ),
  // Een simpel spel in pygame-ce: een eigen venster (`set_mode`) én een
  // game-loop die het scherm bijwerkt (`flip` of `update`). Een losse `import
  // pygame` gaf eerst al punten, ook als er verder niets met pygame gebeurde.
  'pygame-spel': {
    type: 'regex',
    // Zonder `pygame.` ervoor: `import pygame as pg` en `from pygame import
    // display` zijn ook gewoon, en gaven eerst "niet aan basis".
    pattern: /\bdisplay\.(?:(?<d0>set_mode)|(?<d1>flip|update))\s*\(/g,
    in: ['py'],
    delen: ['een venster', 'een game-loop'],
    minDelen: 2,
  },
  // Pymunk telt pas met een object uit de fysica, niet met de import.
  pymunk: py(/\b(?:pymunk|pm)\.(?:Space|Body|Circle|Poly|Segment)\s*\(/g),
};

const uitLeerdoelen = leerdoelenNaarConfig(leerdoelenJson, DETECTIE);

export const playConfig: CheckerConfig = {
  subjects: uitLeerdoelen.subjects,
  tracks: uitLeerdoelen.tracks,
  concepts: uitLeerdoelen.concepts,
  leerdoelen: uitLeerdoelen.leerdoelen,
  // Een beoordeling van vóór de niveaus heeft geen leerroute en opent op
  // niveau 1: dat lijkt het meest op de indeling van toen. Helemaal gelijk is
  // het niet meer (november 2026): op niveau 1 tellen geluid, video en
  // database.json niet mee, en zijn botsingen, een muur en repeat_forever
  // basis in plaats van gevorderd. Zo'n beoordeling krijgt bij het openen
  // dus die indeling.
  zonderLeerroute: '1',
  // Uitgezette code telt niet: `# pygame.display.set_mode(...)` gaf eerst
  // een spel in pygame-ce, en `# levels = [...]` levels.
  commentaar: { py: 'python' },

  fileKinds: [
    { id: 'py', label: 'Python' },
    { id: 'json', label: 'Database' },
    { id: 'image', label: 'Afbeeldingen' },
    { id: 'audio', label: 'Geluid' },
    { id: 'video', label: "Video's" },
    ...BEELD_SOORTEN,
    { id: 'other', label: 'Overig' },
  ],

  classify,
  textKinds: ['py', 'json'],
  // Alleen de schermafbeeldingen: de plaatjes van het spel stonden eerst als
  // "Foto's" in het rapport.
  imageKinds: ['schermafbeelding'],
  ...beeldenConfig({ titel: 'Beelden van het spel', kop: 'Beelden van je spel' }),
  accept: `.zip,.py,.json,.png,.jpg,.jpeg,.gif,.webp,.bmp,.mp3,.wav,.ogg,${BEELDEN_ACCEPT}`,

  teacher: {
    password: 'coderius-docent',
    storageKey: storageKey('play', 'playChecker.docentUnlocked'),
  },
  pdfFilename: (d) => `Beoordeling play-project - ${todayStamp(d)}.pdf`,
};
