// Bouwt één zelfstandig HTML-document uit de projectbestanden voor de
// preview-iframe: gelinkte stylesheets, scripts en afbeeldingen uit het
// project worden ge-inline'd, en console-output gaat via postMessage naar de
// host. (Gegeneraliseerde port van web-docs' CodeEditor/buildDoc.ts: werkt
// met willekeurige bestandsnamen en mappen in plaats van vaste
// style.css/script.js.)

import {
  FOUT_MELDING,
  type Gebouwd,
  type Stuk,
  type Wijziging,
  berichten,
  eigen,
  voegSamen,
} from '@coderius/shared/components/FoutMelding/document';

export const MESSAGE_SOURCE = 'coderius-editor';

function consoleInterceptor(token: string): string {
  return `<script>
(function(){${berichten(`source: '${MESSAGE_SOURCE}', token: '${token}'`)}
  window.addEventListener('error', function(e) {
    var f = e.error === undefined ? null : e.error;
    var m = e.message;
    send('error', [${FOUT_MELDING}]);
    meldFout(f === null ? m : f, e.lineno, e.filename);
  });
  // Een link naar een ander bestand in het project (<a href="over.html">):
  // de iframe heeft geen bestandslocatie, dus zo'n klik liep dood op een
  // lege pagina. De editor bouwt dan dát bestand als voorbeeld. Een anker
  // (href="#boven") of een lege href zou de hele editor-site in de iframe
  // laden, want een srcdoc-document erft de basis-URL van de pagina
  // eromheen; een anker scrolt daarom hier, een lege href herlaadt de eigen
  // pagina. Externe links en target="_blank" blijven aan de browser; een
  // handler van de leerling die preventDefault doet, gaat voor.
  document.addEventListener('click', function(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (href === null || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.indexOf('//') === 0) return;
    var target = a.getAttribute('target');
    if (target && target !== '_self') return;
    e.preventDefault();
    if (href.charAt(0) === '#') {
      var doel = href.length > 1 ? document.getElementById(href.slice(1)) : null;
      if (doel) { doel.scrollIntoView(); } else if (href.length === 1) { window.scrollTo(0, 0); }
      return;
    }
    window.parent.postMessage({ source: '${MESSAGE_SOURCE}', token: '${token}', type: 'navigate', href: href }, '*');
  });
})();
<\/script>`;
}

// Pad-resolutie relatief aan het entry-bestand: "./stijl.css", "map/app.js",
// "../style.css" worden allemaal teruggebracht naar een projectpad.
export function resolvePath(baseDir: string, href: string): string {
  const raw = href.startsWith('./') ? href.slice(2) : href;
  const joined = raw.startsWith('/') ? raw.slice(1) : baseDir ? `${baseDir}/${raw}` : raw;
  const parts: string[] = [];
  for (const part of joined.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function escapeForInline(code: string, tag: string): string {
  // Voorkom dat een letterlijke sluittag in leerlingcode het document breekt.
  return code.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
}

function isExternalRef(ref: string): boolean {
  return /^(https?:)?\/\//.test(ref) || ref.startsWith('data:');
}

// Afbeeldingen komen als data:-URL binnen (zie readFiles.ts in de
// website-checker) — die herkennen we zo, in plaats van ze als platte
// tekst te behandelen zoals CSS/JS.
function isAssetDataUrl(content: string): boolean {
  return content.startsWith('data:');
}

// url(...) in geïnlinede CSS is relatief aan de map van dát CSS-bestand,
// niet aan de HTML-entry — dus baseDir hier is per stylesheet anders.
function rewriteCssUrls(
  css: string,
  cssBaseDir: string,
  files: Readonly<Record<string, string>>,
): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, _quote: string, ref: string) => {
    if (isExternalRef(ref)) return full;
    const path = resolvePath(cssBaseDir, ref);
    const asset = files[path];
    if (asset === undefined || !isAssetDataUrl(asset)) return full;
    return `url(${asset})`;
  });
}

/**
 * Bouwt het document van het voorbeeld, en onthoudt van elke regel uit welk
 * bestand hij komt (`voegSamen`).
 */
export function bouwDoc(
  files: Readonly<Record<string, string>>,
  entry: string,
  token: string,
): Gebouwd {
  const html = files[entry] ?? '';
  const baseDir = entry.includes('/') ? entry.slice(0, entry.lastIndexOf('/')) : '';
  const wijzigingen: Wijziging[] = [];

  // Console-interceptor als allereerste script, zodat ook inline <script>-tags
  // en laadfouten in de console van de editor terechtkomen.
  const interceptor = consoleInterceptor(token);
  const hoofd = html.indexOf('<head>');
  if (hoofd >= 0) {
    const na = hoofd + '<head>'.length;
    // Met een regeleinde erna: wat na <head> staat, begint op een eigen regel
    // en hoort zo bij de HTML (een inline script daar heeft dan een regel).
    wijzigingen.push({ begin: na, eind: na, door: [eigen(`\n${interceptor}\n`)] });
  } else {
    wijzigingen.push({ begin: 0, eind: 0, door: [eigen(`${interceptor}\n`)] });
  }

  // <link rel="stylesheet" href="..."> -> <style> met de projectinhoud
  // (met url(...) daarbinnen herschreven naar data-URL's van bekende
  // afbeeldingen).
  for (const link of html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*\/?>/gi)) {
    const href = link[0].match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || isExternalRef(href)) continue;
    const path = resolvePath(baseDir, href);
    const css = files[path];
    if (css === undefined) continue;
    const cssBaseDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    wijzigingen.push({
      begin: link.index,
      eind: link.index + link[0].length,
      door: [
        eigen('<style>\n'),
        {
          tekst: escapeForInline(rewriteCssUrls(css, cssBaseDir, files), 'style'),
          bestand: path,
          regel: 1,
        },
        // Ook hier begint wat erna in de HTML staat op een eigen regel.
        eigen('\n</style>\n'),
      ],
    });
  }

  // <script src="..."></script> -> inline script, in een blok: zo houdt elk
  // bestand zijn eigen let en const, zoals met de try die er eerst stond (twee
  // scripts met elk een `const knop` werkten, en moeten blijven werken), en
  // zoals in de web-cursus. Geen try meer: een fout komt zo in het
  // error-event, met de regel, en een vergeten accolade gaf een melding over
  // de catch van de editor. De accolade en de sluittag van het blok horen bij
  // het bestand, zonder regel: een vergeten accolade meldt de browser daar,
  // en dan zegt de melding "Fout in script.js".
  // defer/async betekent normaal "voer pas uit ná het parsen van de hele
  // pagina" — een inline script kan dat niet nabootsen, dus zulke scripts
  // worden apart verzameld en pas vlak vóór </body> ingevoegd (in
  // volgorde van voorkomen), net als bij een echte uitgestelde load. Zonder
  // dit breekt elk project dat de in de cheatsheet aangeraden
  // `<script src="script.js" defer>`-in-<head>-conventie volgt: DOM-elementen
  // bestaan dan nog niet op het moment dat het script anders inline zou
  // draaien.
  const uitgesteld: Stuk[] = [];
  for (const script of html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi)) {
    const src = script[1];
    if (isExternalRef(src)) continue;
    const path = resolvePath(baseDir, src);
    const js = files[path];
    if (js === undefined) continue;
    const inline: Stuk[] = [
      eigen('<script>\n{\n'),
      { tekst: escapeForInline(js, 'script'), bestand: path, regel: 1 },
      { tekst: '\n}\n</script>', bestand: path, regel: null },
      // Wat in de HTML na de tag stond, begint op een eigen regel: anders
      // telde een inline script daar mee als dit bestand.
      eigen('\n'),
    ];
    // Het attribuut zoeken we in de tag zónder het src-deel: anders telt
    // een bestandsnaam als "async.js" ook als uitgesteld.
    const attributes = script[0].replace(/src=["'][^"']*["']/i, '');
    const eind = script.index + script[0].length;
    if (/\s(defer|async)(?=[\s>=/])/i.test(attributes)) {
      uitgesteld.push(...inline);
      wijzigingen.push({ begin: script.index, eind, door: [] });
    } else {
      wijzigingen.push({ begin: script.index, eind, door: inline });
    }
  }
  if (uitgesteld.length > 0) {
    const slot = html.indexOf('</body>');
    if (slot >= 0) {
      wijzigingen.push({ begin: slot, eind: slot, door: uitgesteld });
    } else {
      wijzigingen.push({
        begin: html.length,
        eind: html.length,
        door: [eigen('\n'), ...uitgesteld],
      });
    }
  }

  const { doc, plek } = voegSamen(html, entry, wijzigingen);

  // Wat hieronder nog verandert, blijft op dezelfde regel: een data-URL heeft
  // geen regeleinde.
  let result = doc;

  // <img src="..."> -> data-URL van het bekende bestand, want de
  // preview-iframe heeft geen echte bestandslocatie (alleen srcDoc) waar een
  // relatief pad ooit naar zou kunnen wijzen.
  // Hetzelfde voor geluid en video (<audio>, <video>, <source>), die
  // leerlingen sinds de uploadknop ook in hun project zetten.
  result = result.replace(
    /<(img|audio|video|source)\b([^>]*)\ssrc=["']([^"']+)["']([^>]*)>/gi,
    (tag, naam: string, before: string, src: string, after: string) => {
      if (isExternalRef(src)) return tag;
      const path = resolvePath(baseDir, src);
      const asset = files[path];
      if (asset === undefined || !isAssetDataUrl(asset)) return tag;
      return `<${naam}${before} src="${asset}"${after}>`;
    },
  );

  // <link rel="icon" href="..."> -> het icoon uit het project.
  result = result.replace(/<link\b[^>]*rel=["'](?:shortcut )?icon["'][^>]*>/gi, (linkTag) => {
    const href = linkTag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || isExternalRef(href)) return linkTag;
    const asset = files[resolvePath(baseDir, href)];
    if (asset === undefined || !isAssetDataUrl(asset)) return linkTag;
    return linkTag.replace(/href=["'][^"']+["']/i, `href="${asset}"`);
  });

  return { doc: result, plek };
}

export function buildDoc(
  files: Readonly<Record<string, string>>,
  entry: string,
  token: string,
): string {
  return bouwDoc(files, entry, token).doc;
}
