// Runtime-assets worden self-hosted geserveerd (geen CDN), onder de baseUrl
// van de site (/ide/pyodide/, niet /pyodide/ op de vak-host): Pyodide uit
// node_modules (createConfig zet hem onder pyodide/), Monaco uit de static-map
// van @coderius/editor.
import { setMonacoBaseUrl } from '@coderius/editor/monaco';
import { setPlaySpelerUrl } from '@coderius/editor/runners/play';
import { setPyodideBaseUrl } from '@coderius/python-runner/PyodideProvider';
import siteConfig from '@generated/docusaurus.config';
import { spelerAdres } from './spelerAdres';

setPyodideBaseUrl(`${siteConfig.baseUrl}pyodide/`);
setMonacoBaseUrl(`${siteConfig.baseUrl}monaco/vs`);

// Een project 'Python met play' speelt af op de spelerpagina van play, op
// de vak-host: /play/speler, zonder slash (play bouwt met trailingSlash:
// false). Daar staan de wheels van play en de zandbak van de speeltuinen. Het
// pad komt uit de registry; op het oude subdomein ide.coderius.nl is het het
// volle adres op informatica.coderius.nl (spelerAdres.ts).
setPlaySpelerUrl(spelerAdres(typeof window === 'undefined' ? '' : window.location.origin));
