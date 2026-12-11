// Een project in een link naar de Online Editor (de IDE): de bestanden reizen
// mee in het #-deel van de URL, als base64 van JSON (UTF-8). Niets ervan
// bereikt een server. Fullstack zet zo'n link onder elk voorbeeld dat een hele
// FastAPI-app is (src/editorlink), en de IDE maakt er een project van
// (ProjectEditorImpl). Beide kanten gebruiken dit bestand: verander je het
// formaat, dan veranderen ze samen.

const PREFIX = '#project=';
/**
 * De naam van het tabblad waarin een link "Open in de editor" opent. Een
 * tweede link komt in hetzelfde tabblad: alleen het #-deel verandert, dus de
 * editor laadt niet opnieuw, en Python en FastAPI ook niet.
 */
const EDITOR_TAB = 'coderius-editor';

/** Hoeveel een link hoogstens meedraagt: een les, geen heel project met plaatjes. */
const MAX_BESTANDEN = 40;
const MAX_TEKENS = 400_000;

function naarBase64(tekst) {
  const bytes = new TextEncoder().encode(tekst);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function vanBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** Een pad zoals de editor het toestaat: relatief, zonder .. of rare tekens. */
function geldigPad(pad) {
  return (
    typeof pad === 'string' &&
    pad.length > 0 &&
    !pad.startsWith('/') &&
    !pad.endsWith('/') &&
    !pad.includes('//') &&
    !pad.includes('..') &&
    !/[\\:*?"<>|]/.test(pad)
  );
}

/**
 * Het #-deel van een link met dit project.
 * `open` is het bestand dat de editor laat zien (een script naast de app, zoals
 * `bezoeker.py` in Veiligheid); zonder is dat het startbestand.
 * @param {{ naam: string, runnerId: string, entry: string, files: Record<string, string>, open?: string }} project
 */
function maakProjectHash(project) {
  const json = JSON.stringify({
    naam: project.naam,
    runnerId: project.runnerId,
    entry: project.entry,
    files: project.files,
    ...(project.open && project.open !== project.entry ? { open: project.open } : {}),
  });
  return `${PREFIX}${encodeURIComponent(naarBase64(json))}`;
}

/**
 * Het project uit een #-deel, of null als het er geen (goed) project in zit.
 * Een link kan van iedereen komen: alleen wat precies klopt, telt.
 * @param {string} hash
 * @param {readonly string[]} runners de runners die de editor kent
 */
function leesProjectHash(hash, runners) {
  if (typeof hash !== 'string' || !hash.startsWith(PREFIX)) return null;
  let data;
  try {
    data = JSON.parse(vanBase64(decodeURIComponent(hash.slice(PREFIX.length))));
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { naam, runnerId, entry, files, open } = data;
  if (typeof naam !== 'string' || naam.trim() === '' || naam.length > 120) return null;
  if (typeof runnerId !== 'string' || !runners.includes(runnerId)) return null;
  if (typeof files !== 'object' || files === null || Array.isArray(files)) return null;
  const paden = Object.keys(files);
  if (paden.length === 0 || paden.length > MAX_BESTANDEN) return null;
  let tekens = 0;
  for (const pad of paden) {
    if (!geldigPad(pad) || typeof files[pad] !== 'string') return null;
    tekens += files[pad].length;
  }
  if (tekens > MAX_TEKENS) return null;
  if (typeof entry !== 'string' || !(entry in files)) return null;
  if (open !== undefined && (typeof open !== 'string' || !(open in files))) return null;
  return { naam: naam.trim(), runnerId, entry, files: { ...files }, open: open ?? entry };
}

module.exports = {
  PREFIX,
  EDITOR_TAB,
  MAX_BESTANDEN,
  MAX_TEKENS,
  maakProjectHash,
  leesProjectHash,
};
