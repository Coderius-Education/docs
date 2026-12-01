const path = require('node:path');

// Docusaurus haalt een emoji vooraan het label van een overzichtskaart
// (DocCard) en zet hem als icoon voor de titel. Sinds 3.10.2 herkent hij die
// met /^\p{RGI_Emoji}$/v. De v-vlag kennen Chrome vanaf 112, Firefox vanaf 116
// en Safari vanaf 17. .browserslistrc belooft ook oudere browsers (Chrome
// 109), en de vertaler kan deze regex niet omzetten: in de bundel staat
// RegExp("^\\p{RGI_Emoji}$","v"). Op zo'n browser gooit elke overzichtspagina
// dan een SyntaxError bij de eerste kaart, en blijft de pagina leeg.
//
// Wij tonen dat icoon niet (theme/DocCard/Heading), dus de herkenning hoeft
// niet te draaien. De bundel krijgt op de plek van emojiUtils.js een versie
// die nooit een emoji vindt (vervangers/emojiUtils.mjs). Een eigen DocCard
// kan niet: die leest de beschrijving van een les met useDocById, en het
// gedeelde pakket ziet een andere kopie van de docs-plugin dan het thema
// (zie theme/DocPaginator).
//
// Het patroon kijkt naar het pad van het bestand na het oplossen:
// theme-common importeert het met een relatief pad.
const EMOJI_UTILS = /[\\/]@docusaurus[\\/]theme-common[\\/]lib[\\/]utils[\\/]emojiUtils\.js$/;
const VERVANGER = path.join(__dirname, '..', 'vervangers', 'emojiUtils.mjs');

module.exports = function geenEmojiPlugin() {
  return {
    name: 'coderius-geen-emoji',
    configureWebpack(_config, _isServer, { currentBundler }) {
      const { NormalModuleReplacementPlugin } = currentBundler.instance;
      return { plugins: [new NormalModuleReplacementPlugin(EMOJI_UTILS, VERVANGER)] };
    },
  };
};

module.exports.EMOJI_UTILS = EMOJI_UTILS;
module.exports.VERVANGER = VERVANGER;
