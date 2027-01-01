import { BEELD_SOORTEN, beeldSoort, beeldenConfig } from './beelden';
import { lijktBibliotheek } from './bibliotheek';
import type { CommentaarTaal } from './commentaar';
import type { CheckerConfig } from './types';

// De algemene nakijker: geen conceptenlijst van een cursus, wel inzicht in
// wat een leerling inlevert. Voor een project dat bij geen cursus hoort (de
// meesterproef: een model in Blender, een programma in C++ of C#) kan geen
// lijst zeggen wat erin moet staan. Wat de docent dan wil weten: welke talen,
// hoeveel code, welke bestanden, en hoe het eruitziet. Daarna leest hij de
// code, zet er vragen bij voor het gesprek en schrijft zijn opmerkingen.
//
// De engine is dezelfde als die van de cursussen (upload, beelden, code
// bekijken, vragen, opmerkingen, PDF); alleen het projectoverzicht
// (overzicht.ts) komt op de plek van de concepten.

interface Taal {
  id: string;
  label: string;
  ext: string[];
  /** Hoe commentaar eruitziet; zonder telt de taal geen commentaar. */
  commentaar?: CommentaarTaal;
}

/**
 * De programmeertalen die het overzicht herkent, aan de extensie. C, C++, C#,
 * Java en hun verwanten schrijven commentaar zoals JavaScript (`//` en
 * `/* *\/`), een shell-script zoals Python (`#`).
 */
export const TALEN: readonly Taal[] = [
  { id: 'py', label: 'Python', ext: ['py', 'pyw'], commentaar: 'python' },
  { id: 'html', label: 'HTML', ext: ['html', 'htm', 'jinja', 'j2'], commentaar: 'html' },
  { id: 'css', label: 'CSS', ext: ['css', 'scss'], commentaar: 'css' },
  { id: 'js', label: 'JavaScript', ext: ['js', 'mjs', 'cjs', 'jsx'], commentaar: 'js' },
  { id: 'ts', label: 'TypeScript', ext: ['ts', 'tsx'], commentaar: 'js' },
  {
    id: 'c',
    label: 'C en C++',
    ext: ['c', 'h', 'cpp', 'hpp', 'cc', 'cxx', 'hh', 'hxx', 'ino'],
    commentaar: 'js',
  },
  { id: 'cs', label: 'C#', ext: ['cs'], commentaar: 'js' },
  { id: 'java', label: 'Java', ext: ['java'], commentaar: 'js' },
  { id: 'kotlin', label: 'Kotlin', ext: ['kt', 'kts'], commentaar: 'js' },
  { id: 'gd', label: 'GDScript', ext: ['gd'], commentaar: 'gdscript' },
  { id: 'php', label: 'PHP', ext: ['php'], commentaar: 'js' },
  { id: 'rust', label: 'Rust', ext: ['rs'], commentaar: 'js' },
  { id: 'go', label: 'Go', ext: ['go'], commentaar: 'js' },
  { id: 'swift', label: 'Swift', ext: ['swift'], commentaar: 'js' },
  { id: 'lua', label: 'Lua', ext: ['lua'] },
  { id: 'sql', label: 'SQL', ext: ['sql'] },
  { id: 'shell', label: 'Shell', ext: ['sh', 'bash', 'zsh', 'ps1'], commentaar: 'python' },
];

// Tekst die geen code is: de docent kan hem lezen, maar zijn regels tellen
// niet als regels code.
const TEKST = ['md', 'txt', 'rst'];
const GEGEVENS = ['json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'ini', 'cfg'];

// Alleen geteld, niet gelezen.
const PROJECT = [
  'godot',
  'tscn',
  'tres',
  'sln',
  'csproj',
  'vcxproj',
  'unity',
  'prefab',
  'uproject',
];
const PROJECT_NAAM = /(?:^|\/)(?:CMakeLists\.txt|Makefile|Dockerfile)$/;
const MODEL = ['blend', 'obj', 'fbx', 'stl', 'gltf', 'glb', 'dae', '3mf', 'ply'];
const PLAATJE = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
const AFBEELDING = [...PLAATJE, 'svg', 'bmp', 'ico', 'tga', 'exr', 'hdr', 'psd', 'kra', 'xcf'];
const GELUID = ['mp3', 'wav', 'ogg', 'flac', 'm4a'];
const DOCUMENT = ['pdf', 'docx', 'doc', 'pptx', 'ppt', 'xlsx', 'odt', 'odp'];

// Wat een compiler of een programma zelf aanmaakt. Een C#-project zet zijn
// build in bin/ en obj/, Visual Studio in Debug/, Release/ en x64/, Rust in
// target/, Unity in Library/ en Temp/. `.obj` is daar een objectbestand van
// de compiler; overal anders is het een 3D-model.
const GEBOUWD_MAP = /(?:^|\/)(?:bin|obj|Debug|Release|x64|x86|target|\.vs|Library|Temp)\//;
const GEBOUWD = [
  'exe',
  'dll',
  'o',
  'a',
  'so',
  'lib',
  'pdb',
  'ilk',
  'class',
  'jar',
  'pyc',
  'blend1',
  'meta',
  'import',
  'uid',
];

// Een lockfile schrijft de pakketbeheerder, niet de leerling: duizenden
// regels die anders als "gegevens" bovenaan het overzicht stonden.
const LOCKFILE =
  /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|Cargo\.lock|uv\.lock|composer\.lock)$/;

const PER_EXT = new Map<string, string>();
for (const taal of TALEN) for (const e of taal.ext) PER_EXT.set(e, taal.id);
for (const e of TEKST) PER_EXT.set(e, 'tekst');
for (const e of GEGEVENS) PER_EXT.set(e, 'gegevens');
for (const e of PROJECT) PER_EXT.set(e, 'project');
for (const e of MODEL) PER_EXT.set(e, 'model');
for (const e of AFBEELDING) PER_EXT.set(e, 'afbeelding');
for (const e of GELUID) PER_EXT.set(e, 'geluid');
for (const e of DOCUMENT) PER_EXT.set(e, 'document');
for (const e of GEBOUWD) PER_EXT.set(e, 'gebouwd');

const extVan = (pad: string) => {
  const naam = pad.slice(pad.lastIndexOf('/') + 1);
  const punt = naam.lastIndexOf('.');
  return punt <= 0 ? '' : naam.slice(punt + 1).toLowerCase();
};

/** De soort van een bestand in de algemene nakijker. */
export function soortVan(pad: string): string {
  if (GEBOUWD_MAP.test(pad)) return 'gebouwd';
  const ext = extVan(pad);
  // Elke video is een opname, en een map screenshots telt op elke diepte: in
  // een vrij project is er geen regel voor waar de beelden horen.
  const beeld = beeldSoort(pad, {
    isPlaatje: PLAATJE.includes(ext),
    videoAltijd: true,
    overal: true,
  });
  if (beeld) return beeld;
  if (PROJECT_NAAM.test(pad)) return 'project';
  return PER_EXT.get(ext) ?? 'overig';
}

const stempel = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface AlgemeneOpties {
  /** De sleutel voor de docentweergave, uit storageKey(site, …). */
  storageKey: string;
  /** Hoe het werk heet, voor de naam van de PDF: 'Meesterproef'. */
  naam: string;
}

/** Een nakijker zonder conceptenlijst: het projectoverzicht en de rest van de engine. */
export function algemeneConfig({ storageKey, naam }: AlgemeneOpties): CheckerConfig {
  const talen = TALEN.map((t) => t.id);
  return {
    subjects: [],
    concepts: [],
    overzicht: { code: talen, nietEigen: ['gebouwd'] },
    fileKinds: [
      ...TALEN.map((t) => ({ id: t.id, label: t.label, verbergLeeg: true })),
      { id: 'tekst', label: 'Tekst', verbergLeeg: true },
      { id: 'gegevens', label: 'Gegevens en instellingen', verbergLeeg: true },
      { id: 'project', label: 'Projectbestanden', verbergLeeg: true },
      { id: 'model', label: '3D-modellen', verbergLeeg: true },
      { id: 'afbeelding', label: 'Afbeeldingen', verbergLeeg: true },
      ...BEELD_SOORTEN,
      { id: 'geluid', label: 'Geluid', verbergLeeg: true },
      { id: 'document', label: 'Documenten', verbergLeeg: true },
      { id: 'overig', label: 'Overig', verbergLeeg: true },
      { id: 'gebouwd', label: 'Gebouwd (telt niet)', verbergLeeg: true },
    ],
    classify: soortVan,
    textKinds: [...talen, 'tekst', 'gegevens'],
    imageKinds: ['schermafbeelding'],
    ...beeldenConfig({ titel: 'Beelden van het project', kop: '' }),
    // De leerlingpagina past op één scherm, en de uitleg staat er alleen
    // vóór de upload. De zin bij een project zonder beelden zegt daarom zelf
    // wat de leerling doet, in plaats van naar een kop te wijzen.
    beeldenLeeg: {
      docent: 'Geen schermafbeeldingen of video in de upload.',
      leerling:
        'Je hebt geen schermafbeeldingen of video meegestuurd. Dat hoeft niet, tenzij je docent erom vraagt. Wil je het wel: zet ze in een map screenshots in je projectmap, en upload je project opnieuw.',
    },
    compact: true,
    commentaar: Object.fromEntries(
      TALEN.filter((t) => t.commentaar).map((t) => [t.id, t.commentaar as CommentaarTaal]),
    ),
    bibliotheek: (pad, inhoud) => LOCKFILE.test(pad) || lijktBibliotheek(pad, inhoud),
    // Leeg: de bestandskiezer laat elk bestand toe. Een vrij project kan in
    // elke taal en elk programma gemaakt zijn.
    accept: '',
    teacher: { password: 'coderius-docent', storageKey },
    pdfFilename: (d) => `Beoordeling ${naam} - ${stempel(d)}.pdf`,
  };
}
