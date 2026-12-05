import type { Leerdoelen } from '@coderius/shared/leerdoelen';
import type { CommentaarTaal } from './commentaar';
import type { Overzicht } from './overzicht';

// Domein-onafhankelijke types voor de gedeelde 'nakijken'-checker. Een site
// levert een CheckerConfig aan (welke concepten, hoe bestanden te classificeren,
// welke onderwerpen) en de engine analyseert een geüpload project client-side.

/**
 * De moeilijkheid van een concept. Expert staat in de tabellen van godot en
 * fullstack; voor het cijfer telt het als gevorderd (packages/shared/leerdoelen).
 */
export type Level = 'basis' | 'gevorderd' | 'expert';

/** De moeilijkheden in volgorde, van makkelijk naar moeilijk. */
export const LEVELS: readonly Level[] = ['basis', 'gevorderd', 'expert'];

export interface ProjectFile {
  /** Genormaliseerd, "/"-gescheiden pad, geen leidende "/". */
  path: string;
  /** Kind-id uit config.classify (bv. 'py', 'html', 'css', 'image', 'other'). */
  kind: string;
  /** Tekstinhoud (voor tekst-kinds), data-URL (voor image-kinds), of null. */
  content: string | null;
  /**
   * Een video (video-kinds) als Blob. IndexedDB bewaart hem zo zonder
   * omzetting, en uit een gekozen bestand leest de browser pas iets als hij
   * hem afspeelt of bewaart: als data-URL was hij een derde groter, en las
   * ook de pagina van de leerling elke video helemaal in.
   */
  blob?: Blob;
  sizeBytes: number;
  tooLarge: boolean;
}

export type ProjectFiles = Record<string, ProjectFile>;

/** Hoe een concept gedetecteerd wordt. */
export type ConceptDetect =
  | {
      type: 'regex';
      /** Globaal (`/g`) patroon, geteld over de inhoud van bestanden. */
      pattern: RegExp;
      /** Beperk tot bepaalde kinds; standaard alle tekst-kinds. */
      in?: string[];
      /**
       * Hoe vaak het patroon minstens moet voorkomen (standaard 1). Zo houd je
       * twee concepten uit elkaar die hetzelfde patroon delen: "twee
       * IR-sensoren" en "vier IR-sensoren" zijn allebei `AnalogIR(`, alleen
       * met een andere drempel.
       */
      minCount?: number;
      /**
       * Een concept met onderdelen ("ol & ul, li", "flexbox of grid"): het
       * rapport noemt welke onderdelen gevonden zijn. Een lijst namen hoort bij
       * benoemde groepen d0, d1, … in het patroon (de eerste die past, telt);
       * `true` neemt de eerste gewone groep die iets vond, zoals de tagnaam van
       * een selector.
       */
      delen?: string[] | true;
      /**
       * Hoeveel verschillende onderdelen (zie `delen`) er minstens moeten zijn.
       * `minCount` telt treffers, dus drie keer dezelfde node telt daar als
       * drie; Godot's "meerdere nieuwe nodes" wil drie verschillende.
       */
      minDelen?: number;
      /**
       * De onderdelen zijn soorten die de leerling zelf vond (de nieuwe nodes
       * van Godot), en het aantal van het concept is het aantal soorten, niet
       * het aantal treffers. Een CanvasModulate in twee scènes stond er eerst
       * als "(2×)", en dat las als twee nieuwe nodes. De naam blijft zoals hij
       * in het bestand staat (`CanvasModulate`, niet `canvasmodulate`). Alleen
       * met `delen: true`.
       */
      soorten?: boolean;
      /**
       * `minCount` en `minDelen` moeten in één bestand gehaald worden, niet
       * over alle bestanden samen. Drie scripts met 1, 2 en 2 sensoren zijn
       * geen robot met vier sensoren.
       */
      perBestand?: boolean;
      /**
       * Zoek ook in commentaar (zie `commentaar` op de config). Alleen voor
       * een concept dat óver commentaar gaat, zoals "toelichting in comments".
       */
      metCommentaar?: boolean;
    }
  | {
      /** "Aanwezig" als een bestandspad hierop matcht (mappenstructuur-check). */
      type: 'path';
      pattern: RegExp;
      /**
       * Optioneel: en de inhoud van dat bestand past hierop. Een leeg
       * bestand met de goede naam telde eerst ook. Het bestand moet dan wel
       * gelezen worden: zijn soort staat in `textKinds`.
       */
      inhoud?: RegExp;
    }
  | {
      /**
       * Niet uit de bestanden af te leiden — de docent vinkt dit zelf aan.
       * Voor alles wat je alleen met je ogen vaststelt: is het frame gebouwd,
       * rijdt de robot om een obstakel heen. `analyze()` laat zo'n concept
       * altijd op `used: false` staan; de docentweergave maakt er een
       * vinkvakje van.
       */
      type: 'handmatig';
    };

/**
 * Een cursus met twee leerroutes geeft per concept een niveau per route. Een
 * kale `Level` betekent: in elke track hetzelfde. `null` bij een route: het
 * concept hoort niet bij die route en telt daar niet mee.
 */
export type ConceptLevel = Level | Record<string, Level | null>;

export interface Concept {
  id: string;
  /** Verwijst naar een SubjectInfo.id. */
  subject: string;
  /** Groepskop binnen het onderwerp (kaartje in het rapport). */
  group: string;
  /** Nederlandstalig label voor de checklist. */
  label: string;
  level: ConceptLevel;
  /**
   * Optioneel: de denkvaardigheid van Bloom (onthouden, begrijpen, toepassen,
   * analyseren, evalueren, creëren) als tweede as naast het niveau. De
   * rapportage doet er nog niets mee; de leerdoelen van een site leggen hem
   * vast. Het cijfer hangt af van de denkvaardigheid die de docent zag, niet
   * van deze.
   */
  bloom?: string;
  detect: ConceptDetect;
}

/** Een leerroute; alleen nodig als een site er meer dan één heeft. */
export interface TrackInfo {
  id: string;
  label: string;
}

/** Een regel in een bestand van het project (regels tellen vanaf 1). */
export interface Plek {
  bestand: string;
  regel: number;
}

export interface ConceptMatch {
  id: string;
  count: number;
  used: boolean;
  /** Welke onderdelen gevonden zijn, als het concept `delen` heeft. */
  delen?: string[];
  /**
   * Waar het concept staat, hooguit MAX_PLEKKEN regels. Leeg voor een
   * handmatig concept; voor een pad-concept de eerste regel van elk
   * passend bestand.
   */
  plekken?: Plek[];
}

export interface SubjectInfo {
  id: string;
  label: string;
}

export interface FileKindInfo {
  id: string;
  label: string;
  /**
   * Geen teller in het bestandsoverzicht als er geen zijn: de beelden van het
   * werk zijn niet verplicht, en twee tellers met 0 schoven bij play een rij op.
   */
  verbergLeeg?: boolean;
}

export interface CheckerConfig {
  /** Onderwerpen (bv. FastAPI, HTML, Database) in weergavevolgorde. */
  subjects: SubjectInfo[];
  /**
   * Optioneel: concepten die de nakijker herkent maar die niet meetellen
   * voor het niveau, omdat ze niet in de tabel van de docent staan. Het
   * rapport toont de gebruikte apart, onder "Ook gebruikt".
   */
  extra?: ExtraConcept[];
  /**
   * Leerroutes waartussen de docent kan schakelen. Weglaten = één route, en
   * dan gedraagt alles zich als voorheen. De eerste track is de startwaarde.
   */
  tracks?: TrackInfo[];
  concepts: Concept[];
  /**
   * De leerdoelen waar de concepten uit komen (leerdoelenNaarConfig). Met
   * leerdoelen stelt de docentweergave een cijfer voor volgens Bloom.
   */
  leerdoelen?: Leerdoelen;
  /**
   * Handmatige vinkjes die er niet meer zijn, met hun denkvaardigheid. Een
   * oude beoordeling zonder gekozen denkvaardigheid krijgt de hoogste die de
   * docent toen aanvinkte (bloomUitOudeVinkjes).
   */
  oudeVinkjes?: Record<string, string>;
  /**
   * Leerroutes die er niet meer zijn, met de route die er nu voor staat. Een
   * bewaarde beoordeling met een oude route opent op de nieuwe
   * (geldigeTrack), niet stil op de eerste.
   */
  oudeLeerroutes?: Record<string, string>;
  /**
   * De leerroute van een bewaarde beoordeling van toen de site nog geen
   * leerroutes had (track null). Web had één niveau; dat werd niveau 2, met
   * JavaScript, en niveau 1 kwam ervoor zonder JavaScript. Zonder deze optie
   * opende zo'n beoordeling op niveau 1, en verloor hij stil elke JavaScript-rij.
   */
  zonderLeerroute?: string;
  /**
   * Optioneel: toon het projectoverzicht (overzicht.ts) in plaats van de
   * tellers per bestandssoort: per soort het aantal bestanden, de regels en
   * het commentaar, en de lijst van alle bestanden. `code` zijn de soorten
   * die een programmeertaal zijn (hun regels tellen als regels code),
   * `nietEigen` de soorten die niet van de leerling zijn (een build). Bedoeld
   * voor een nakijker zonder conceptenlijst, zoals de algemene (algemeen.ts).
   */
  overzicht?: { code: string[]; nietEigen?: string[] };
  /**
   * Optioneel: de leerlingpagina past op één scherm. Na de upload wordt het
   * uploadvak één regel, en staan het overzicht en de beelden naast elkaar,
   * elk in een vak dat zelf schuift als het te hoog wordt. Op een telefoon
   * staat alles onder elkaar.
   */
  compact?: boolean;
  /** Bestandssoorten voor het bestandsoverzicht (volgorde + labels). */
  fileKinds: FileKindInfo[];
  /** Pad → kind-id. */
  classify: (path: string) => string;
  /** Kinds waarvan de inhoud als tekst wordt gelezen. */
  textKinds: string[];
  /**
   * Optioneel: soorten tekst die de config zelf maakt uit de bestanden, en
   * waarin een concept kan zoeken met `detect.in`. Bijvoorbeeld "alleen de
   * JavaScript uit dit HTML-bestand, zonder commentaar en tekst". Zo zoekt
   * een JavaScript-patroon niet in een alinea of een commentaar.
   */
  afgeleid?: AfgeleideSoort[];
  /**
   * Optioneel: per bestandssoort de taal, zodat commentaar niet meetelt voor
   * een concept (`zonderCommentaar` in commentaar.ts). Een uitgezette regel
   * als `# tof = TimeOfFlight(...)` gaf anders de afstandssensor.
   */
  commentaar?: Record<string, CommentaarTaal>;
  /**
   * Optioneel: een herkenning die van het project zelf afhangt, per concept-id
   * in plaats van de vaste. Godot leest zo de namen van de autoloads uit
   * project.godot: een global die `Spel` heet, telt net zo goed als `Global`.
   */
  detectieVoor?: (files: ProjectFiles) => Record<string, ConceptDetect>;
  /**
   * Optioneel: is dit bestand een bibliotheek die de leerling meelevert, en
   * geen eigen code? Zo'n bestand telt niet mee voor de concepten en niet
   * voor Buiten de lesstof; het rapport noemt het in een waarschuwing.
   * `lijktBibliotheek` uit `bibliotheek.ts` herkent jQuery, Bootstrap en
   * geminificeerde bestanden.
   */
  bibliotheek?: (path: string, content: string) => boolean;
  /** Kinds die als data-URL worden ingelezen (optioneel; bv. afbeeldingen). */
  imageKinds?: string[];
  /**
   * Welke van de imageKinds in de strip staan; standaard allemaal. Web leest
   * ook de plaatjes van de site in (voor de online editor), maar in de strip
   * horen alleen de schermafbeeldingen.
   */
  beeldKinds?: string[];
  /**
   * Kinds die als video (een Blob, zie ProjectFile.blob) worden meegenomen en
   * in de strip met beelden staan, met een stilstaand beeld voor de PDF.
   * Godot: een opname van de game.
   */
  videoKinds?: string[];
  /** De kop boven de foto's en video's in het rapport; standaard "Foto's". */
  beeldenTitel?: string;
  /**
   * Hoe de strip een beeld noemt, enkelvoud en meervoud; standaard
   * afbeelding(en). Godot: schermafbeelding, want "Afbeeldingen" zijn daar in
   * het bestandsoverzicht de sprites.
   */
  beeldNamen?: [string, string];
  /**
   * Het advies aan de leerling bij een video die de docent niet kan afspelen.
   * Standaard: een iPhone op Meest compatibel, of opnemen met de computer.
   * Robotica neemt een rijdende robot op met een telefoon.
   */
  videoAdvies?: string;
  /**
   * Toont de leerling de strip ("Dit ziet je docent bij de beoordeling")?
   * Alleen waar de beelden het bewijs zijn (Godot, robotica): bij web en play
   * zag de leerling anders elk plaatje van zijn site onder "Foto's".
   */
  beeldenVoorLeerling?: boolean;
  /**
   * Wat het rapport zegt als er geen beelden zijn (een eigen regel onder de
   * kop, ook in de PDF), voor de docent en voor de leerling. Zonder deze
   * tekst staat er dan niets. De leerling krijgt een eigen zin: "Geen
   * schermafbeeldingen in de upload" las bij hem als een fout, terwijl
   * beelden niet hoeven.
   */
  beeldenLeeg?: { docent: string; leerling: string };
  /** Accept-attribuut voor de bestandskiezer. */
  accept: string;
  /** Zacht docentwachtwoord (geen echte beveiliging op een statische site). */
  teacher: { password: string; storageKey: string };
  /** Voorgestelde PDF-bestandsnaam. */
  pdfFilename: (date: Date) => string;
  /**
   * Optioneel: toon een "Bekijk in Online Editor"-knop die het project via
   * window.open + postMessage naar de IDE stuurt (alleen zinvol voor projecten
   * die in de web-IDE draaien, bv. HTML/CSS/JS).
   */
  ide?: { url: string };
  /**
   * Optioneel: zoek wat het project gebruikt dat níet in het lesmateriaal
   * staat (een `<canvas>`, `@keyframes`, `fetch()`). Het rapport zet de
   * vondsten in een eigen blok voor de docent, als aanknopingspunt voor het
   * mondeling: wie het zelf heeft uitgezocht kan het uitleggen. Telt nergens
   * mee in de niveausamenvatting.
   */
  buitenLesstof?: (files: ProjectFiles) => Vondst[];
  /**
   * Optioneel: waarschuwingen over de upload zelf die alleen deze cursus kan
   * geven, zoals een Godot-project zonder scènes of alleen een export.
   */
  waarschuwingen?: (files: ProjectFiles) => string[];
  /**
   * Optioneel: wat tussen twee bestanden niet aansluit, zoals een formulierveld
   * dat de functie niet verwacht of een `{{ naam }}` die het dictionary niet
   * meegeeft. Zulke fouten geven vaak geen melding: een lege plek, een 422 of
   * een 404 in een ander bestand dan waar de fout zit. Het rapport toont ze
   * ook aan de leerling, want het is terugkoppeling op zijn eigen code.
   * `files` zijn de bestanden van de leerling, `alle` ook de bibliotheken:
   * een link naar een meegeleverde `htmx.min.js` is geen kapotte link.
   * `opties.losseBestanden`: de upload had geen map en geen zip (Kies
   * bestanden). Onbekend bij een beoordeling van vóór deze vlag.
   */
  samenhang?: (
    files: ProjectFiles,
    alle: ProjectFiles,
    opties?: { losseBestanden?: boolean },
  ) => Samenhangfout[];
}

/** Iets dat tussen twee bestanden van het project niet aansluit. */
export interface Samenhangfout {
  /** Kort: wat er niet klopt, bv. 'Formulierveld zonder parameter'. */
  titel: string;
  /** Een of twee zinnen: wat de leerling ziet en wat hij aanpast. */
  uitleg: string;
  /** De regels aan beide kanten, zodat je ze naast elkaar kunt leggen. */
  plekken: Plek[];
}

/** Iets in het project dat het lesmateriaal niet behandelt. */
export interface Vondst {
  /** Kop waaronder de vondst staat, bv. 'HTML-elementen' of 'JavaScript'. */
  groep: string;
  /** Wat er gevonden is, zoals de leerling het schreef: '<canvas>', '@keyframes'. */
  label: string;
  count: number;
  /** De bestanden waarin het staat, zodat de docent ernaar kan vragen. */
  files: string[];
  /** De regels waar het staat, hooguit MAX_PLEKKEN. */
  plekken?: Plek[];
  /**
   * Het onderwerp (een id uit `subjects`) waar de vondst bij hoort. Het rapport
   * zet hem dan onder dat onderwerp, naast de rijen ervan; zonder onderwerp
   * staat hij in een eigen sectie onderaan.
   */
  onderwerp?: string;
}

/**
 * Een afgeleide soort: per bestand van een van de soorten in `van` een nieuwe
 * tekst. Die tekst moet even lang blijven, met elk regeleinde op zijn plek,
 * want de regelnummers van een vondst wijzen naar het echte bestand. Wat
 * wegvalt, wordt spaties.
 */
export interface AfgeleideSoort {
  /** De naam waaronder een concept hem in `detect.in` noemt. */
  kind: string;
  /** Van welke bestandssoorten hij gemaakt wordt. */
  van: string[];
  /**
   * `alle`: de inhoud van elk eigen bestand van dezelfde soorten, zonder
   * commentaar. Robotica volgt zo een sensor die in `sensoren.py` staat en in
   * `main.py` gelezen wordt.
   */
  maak: (inhoud: string, soort: string, alle: string[]) => string;
}

/** Een concept zonder niveau: wordt herkend en getoond, telt niet mee. */
export type ExtraConcept = Omit<Concept, 'level' | 'bloom'>;

export interface CheckReport {
  fileStats: {
    total: number;
    byKind: Record<string, number>;
    skippedTooLarge: number;
  };
  /** Het projectoverzicht; alleen als de config `overzicht` heeft. */
  overzicht?: Overzicht;
  concepts: ConceptMatch[];
  /** De extra concepten (zie CheckerConfig.extra); leeg zonder. */
  extra?: ConceptMatch[];
  /** Leeg als de config geen `buitenLesstof` heeft. */
  buitenLesstof: Vondst[];
  /**
   * Leeg als de config geen `samenhang` heeft. Optioneel, want een bewaarde
   * beoordeling van vóór deze controle heeft hem niet.
   */
  samenhang?: Samenhangfout[];
  warnings: string[];
}
