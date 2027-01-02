// De kleuren van code, in licht en donker. Licht is github, donker is
// dracula. De twee thema's kleuren niet dezelfde soorten code: dracula liet
// getallen en True/False wit, terwijl ze in licht blauwgroen zijn (issue
// #158); dracula zet sleutelwoorden als `for`, `in` en `print` cursief,
// github niet (#224); en github laat `range`, `len` en de andere ingebouwde
// functies zwart, terwijl ze in donker paars zijn (#223). Een leerling zag
// zijn code dus van vorm veranderen als hij van stand wisselde.
//
// De regel is nu: een soort code die in de ene stand een kleur heeft, heeft
// die ook in de andere, en cursief is alleen commentaar, in beide standen.
// De tinten zelf blijven die van github en dracula, behalve waar een stand
// geen kleur had: daar komt de kleur van de verwante soort (een
// attribuutwaarde als tekst, een CSS-eigenschap als getal).
//
// Elke kleur haalt 4,5:1 op de achtergrond van de code, ook op een
// gemarkeerde regel. github en dracula doen dat niet: commentaar stond in
// licht op 2,7:1 en in donker op 3,0:1, een getal in licht op 2,6:1. LEESBAAR
// geeft die kleuren dezelfde tint, in licht donkerder en in donker lichter.
//
// Gebruikt door createConfig (de codeblokken van elke cursus) en de editor
// van de python-runner (HighlightedEditor). prism-thema.test.tsx legt de
// regel en het contrast vast. De CodeMirror-editors van play en robotica
// volgen dezelfde regel met hun eigen kleuren (CODEMIRROR hieronder).

const { themes } = require('prism-react-renderer');

/** De kleur van een getal (en van True en False): dezelfde tint in beide standen. */
const GETAL_LICHT = '#007776';
const GETAL_DONKER = '#36acaa';

/** De kleur van een ingebouwde functie (`range`, `len`) in licht. */
const INGEBOUWD_LICHT = '#6f42c1';

/**
 * De kleuren van github en dracula die te weinig contrast geven, met dezelfde
 * tint op een helderheid die wel te lezen is.
 *
 * @type {Record<string, string>}
 */
const LEESBAAR = {
  // github, op #f6f8fa
  '#999988': '#6b6b5b', // commentaar
  '#36acaa': GETAL_LICHT, // getal, variabele, CSS-eigenschap
  '#e3116c': '#d10061', // tekst
  '#d73a49': '#c92a3e', // functie
  '#00a4db': '#00729a', // attribuut
  // dracula, op #282a36
  'rgb(98, 114, 164)': '#8799cd', // commentaar
  'rgb(255, 85, 85)': '#ff6b66', // weggehaald
};

/**
 * De stijlen van een thema, met leesbare kleuren.
 *
 * @param {import('prism-react-renderer').PrismTheme['styles']} stijlen
 * @returns {import('prism-react-renderer').PrismTheme['styles']}
 */
const leesbaar = (stijlen) =>
  stijlen.map((regel) => {
    const kleur = LEESBAAR[String(regel.style.color)];
    return kleur ? { ...regel, style: { ...regel.style, color: kleur } } : regel;
  });

const licht = {
  ...themes.github,
  styles: [
    ...leesbaar(themes.github.styles),
    // github kleurde deze soorten niet; dracula wel.
    { types: ['builtin'], style: { color: INGEBOUWD_LICHT } },
    { types: ['char'], style: { color: LEESBAAR['#e3116c'] } },
    { types: ['changed'], style: { color: '#916100' } },
  ],
};

/**
 * Een stijl van dracula zonder cursief: dat is alleen voor commentaar.
 *
 * @param {import('prism-react-renderer').PrismTheme['styles'][number]['style']} stijl
 */
const recht = ({ fontStyle: _cursief, ...stijl }) => stijl;

const donker = {
  ...themes.dracula,
  styles: [
    ...leesbaar(themes.dracula.styles).map((regel) => ({ ...regel, style: recht(regel.style) })),
    { types: ['number', 'boolean'], style: { color: GETAL_DONKER } },
    // dracula kleurde deze soorten niet; github wel.
    {
      types: ['comment', 'prolog', 'doctype', 'cdata'],
      style: { color: LEESBAAR['rgb(98, 114, 164)'], fontStyle: 'italic' },
    },
    { types: ['attr-value'], style: { color: 'rgb(255, 121, 198)' } },
    { types: ['entity', 'url', 'symbol', 'property', 'regex'], style: { color: GETAL_DONKER } },
    { types: ['atrule'], style: { color: 'rgb(241, 250, 140)' } },
    { types: ['function-variable'], style: { color: 'rgb(80, 250, 123)' } },
    { types: ['namespace'], style: { opacity: 0.7 } },
  ],
};

/**
 * De kleuren van de CodeMirror-editors (play, robotica), per soort code in
 * licht en donker. Licht zijn de kleuren van `defaultHighlightStyle`, donker
 * die van oneDark. Die twee kleurden niet dezelfde soorten: oneDark gaf elke
 * variabele en elke aanroep (`range(`, `print(`) een kleur, de lichte stijl
 * niet; en oneDark gaf `in` een andere kleur dan `for`. Hier staan beide
 * standen in één lijst, zodat een soort in beide standen een kleur heeft of
 * in geen van beide. Getallen zijn in donker groen, zoals in licht (#158).
 * Sleutelwoorden en commentaar zijn iets lichter dan in oneDark: die haalden
 * op de regel met de cursor geen 4,5:1.
 *
 * De lijst noemt de soorten bij naam; `codeMirrorStijlen` maakt er met de
 * `tags` en `HighlightStyle` van de site twee stijlen van. Zo hoeft dit
 * pakket CodeMirror niet zelf te laden, en heeft de site maar één kopie.
 */
const CODEMIRROR = [
  { soorten: [['keyword'], ['self']], licht: '#708', donker: '#ca7ce1' },
  { soorten: [['comment']], licht: '#940', donker: '#909aad' },
  { soorten: [['string']], licht: '#a11', donker: '#98c379' },
  { soorten: [['number']], licht: '#164', donker: '#3ecf8e' },
  { soorten: [['bool'], ['null'], ['atom']], licht: '#219', donker: '#d19a66' },
  {
    soorten: [
      ['function', 'variableName'],
      ['function', 'propertyName'],
      ['function', 'definition', 'variableName'],
    ],
    licht: '#00f',
    donker: '#61afef',
  },
  { soorten: [['className']], licht: '#167', donker: '#e5c07b' },
  { soorten: [['invalid']], licht: '#df0000', donker: '#ff6b6b' },
];

/**
 * De kleur van de regelnummers in een donkere CodeMirror-editor. oneDark en
 * het donkere thema van VS Code (web) zetten ze op 3,9:1 en 4,4:1.
 */
const REGELNUMMER_DONKER = '#9aa3b5';

/**
 * De lichte en de donkere stijl van een CodeMirror-editor.
 *
 * @param {{ HighlightStyle: { define: (specs: object[]) => unknown }, tags: Record<string, any> }} cm
 *   `HighlightStyle` uit `@codemirror/language` en `tags` uit `@lezer/highlight`
 * @returns {{ licht: any, donker: any }}
 */
function codeMirrorStijlen({ HighlightStyle, tags }) {
  // ['function', 'definition', 'variableName'] wordt
  // tags.function(tags.definition(tags.variableName)).
  const tag = (pad) => pad.slice(0, -1).reduceRight((t, mod) => tags[mod](t), tags[pad.at(-1)]);
  const stijl = (stand) =>
    HighlightStyle.define(
      CODEMIRROR.map((regel) => ({ tag: regel.soorten.map(tag), color: regel[stand] })),
    );
  return { licht: stijl('licht'), donker: stijl('donker') };
}

module.exports = {
  GETAL_LICHT,
  GETAL_DONKER,
  INGEBOUWD_LICHT,
  CODEMIRROR,
  REGELNUMMER_DONKER,
  codeMirrorStijlen,
  licht,
  donker,
};
