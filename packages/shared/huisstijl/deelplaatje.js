// Het deelplaatje van een cursus: wat WhatsApp, Teams of Slack toont als iemand
// een link deelt (og:image). Het boek van de cursus op zijn eigen kleur, met de
// naam eronder. De tekst staat er als pad in, dus het plaatje hangt niet af van
// de lettertypen van de machine die het tekent.
//
// scripts/genereer-deelplaatjes.mjs maakt er een png van: geen van die
// programma's toont een svg.

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { parse } = require('opentype.js');
const { NEUTRAAL, MARKEER, CURSUSSEN, CURSUS_KLEUREN } = require('./index');
const { boek, xml } = require('./merk');

const BREEDTE = 1200;
const HOOGTE = 630;
// Een lijst met chats snijdt het plaatje vaak vierkant af. Alles wat telt, staat
// daarom in het vierkant in het midden.
const MIDDEN = 570;

function font(pakket, bestand) {
  const map = path.dirname(require.resolve(`${pakket}/package.json`));
  const buf = fs.readFileSync(path.join(map, 'files', bestand));
  return parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}
let letters;
const fonts = () => {
  letters ??= {
    mono: font(
      '@fontsource/atkinson-hyperlegible-mono',
      'atkinson-hyperlegible-mono-latin-700-normal.woff',
    ),
    serif: font('@fontsource/literata', 'literata-latin-700-normal.woff'),
  };
  return letters;
};

/** Stukken tekst achter elkaar, gecentreerd: [[font, tekst, grootte], …]. */
function regel(stukken, basislijn, kleur) {
  const breedtes = stukken.map(([f, t, g]) => f.getAdvanceWidth(t, g));
  let x = (BREEDTE - breedtes.reduce((a, b) => a + b, 0)) / 2;
  return stukken
    .map(([f, t, g], i) => {
      const d = f.getPath(t, x, basislijn, g).toPathData(1);
      x += breedtes[i];
      return `<path d="${d}" fill="${kleur}"/>`;
    })
    .join('');
}

// "code" in de mono en "rius" in de serif, op gelijke x-hoogte, zoals in het
// woordmerk (scripts/genereer-huisstijl.mjs).
function woordmerk(xHoogte) {
  const { mono, serif } = fonts();
  const grootte = (f) => (xHoogte * f.unitsPerEm) / f.tables.os2.sxHeight;
  return [
    [mono, 'code', grootte(mono)],
    [serif, 'rius', grootte(serif)],
  ];
}

/** Het deelplaatje van een cursus (of van 'home') als svg. */
function deelplaatjeSvg(id) {
  const cursus = CURSUSSEN.find((c) => c.id === id);
  if (!cursus) throw new Error(`Geen huisstijl voor ${id}`);
  const k = CURSUS_KLEUREN[id].licht;
  const wit = k['on-primary'];
  const tekening = boek({
    glyph: cursus.glyph,
    kaft: k['primary-darkest'],
    inkt: NEUTRAAL.licht.inkt,
    papier: '#ffffff',
    markeer: MARKEER,
  });
  let tekst;
  if (id === 'home') tekst = regel(woordmerk(58), 505, wit);
  else {
    const { serif } = fonts();
    const grootte = Math.min(100, (100 * MIDDEN) / serif.getAdvanceWidth(cursus.label, 100));
    // Een lange naam staat kleiner, en dan iets hoger: in het midden van de ruimte.
    const basislijn = 462 - (100 - grootte) * 0.35;
    tekst =
      regel([[serif, cursus.label, grootte]], basislijn, wit) + regel(woordmerk(25), 545, wit);
  }
  const titel = id === 'home' ? 'Coderius' : `Coderius ${cursus.label}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BREEDTE} ${HOOGTE}" width="${BREEDTE}" height="${HOOGTE}"><title>${xml(titel)}</title><rect width="${BREEDTE}" height="${HOOGTE}" fill="${k.primary}"/><g transform="translate(600 212) scale(6) translate(-32 -33)">${tekening}</g>${tekst}</svg>\n`;
}

const sha256 = (inhoud) => createHash('sha256').update(inhoud).digest('hex');

module.exports = { deelplaatjeSvg, sha256, BREEDTE, HOOGTE };
