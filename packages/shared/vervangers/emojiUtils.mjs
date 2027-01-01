// Komt in de bundel op de plek van utils/emojiUtils.js van
// @docusaurus/theme-common (plugins/geen-emoji.js). Vindt nooit een emoji:
// een overzichtskaart houdt zo zijn hele label als titel, en het icoon dat
// Docusaurus er dan zelf voor kiest, laat theme/DocCard/Heading weg.
//
// Exporteert dezelfde namen als het origineel; geen-emoji.test.ts bewaakt dat.
export function extractLeadingEmoji(input) {
  return { emoji: null, rest: input };
}
