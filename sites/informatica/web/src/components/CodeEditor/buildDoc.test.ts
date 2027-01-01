import { describe, expect, it } from 'vitest';
import { FOUT_MELDING, buildDoc } from './buildDoc';

// buildDoc van web-docs is de oudere, vaste-bestandsnamen-variant (style.css
// en script.js) van packages/editor/src/runners/web/buildDoc.ts. Die twee
// waren uit elkaar gegroeid: de editor-versie brugt niet-afgevangen
// JavaScript-fouten (window 'error'-event, bijv. een typefout in een inline
// <script> of een fout in een event-handler) naar de console van de leerling,
// de web-versie niet — daar verdween zo'n fout stilletjes in de devtools van
// de browser. Deze tests pinnen die brug én de rest van het inline-werk.

const CSS = 'body{color:red}';
const JS = 'document.getElementById("x")';

function pagina(head: string, body: string): string {
  return `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;
}

describe('buildDoc — console-interceptor', () => {
  it('staat direct na <head>, vóór elk ander script, met de bron code-editor', () => {
    const html = pagina('<script>console.log(1)</script>', '');
    const result = buildDoc(html, '', '');
    expect(result.indexOf('<head>\n<script>')).toBe(html.indexOf('<head>'));
    expect(result.indexOf('<script>')).toBeLessThan(result.indexOf('console.log(1)'));
    expect(result).toContain("source: 'code-editor'");
    expect(result).toContain("type: 'console'");
  });

  it('komt vooraan als er geen <head> is', () => {
    const result = buildDoc('<p>hoi</p>', '', '');
    expect(result.startsWith('<script>')).toBe(true);
    expect(result.endsWith('<p>hoi</p>')).toBe(true);
  });

  it('brugt niet-afgevangen JavaScript-fouten naar de console van de leerling', () => {
    const result = buildDoc(pagina('', ''), '', '');
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("window.addEventListener('error', function(e) {");
    expect(interceptor).toContain(`var melding = ${FOUT_MELDING};`);
    expect(interceptor).toContain("send('error', [melding]);");
    // Een fout in een .then() of een async functie is geen ErrorEvent maar een
    // afgewezen promise; zonder deze listener blijft de console daar leeg.
    expect(interceptor).toContain("window.addEventListener('unhandledrejection', function(e) {");
  });

  it('meldt zich als de eigen pagina, en meldt het als die verlaten wordt', () => {
    // Issue #88: na een klik op een link in het voorbeeld kwam de leerling
    // niet meer terug. Een gevolgde link draagt dit script niet, dus "eigen"
    // komt alleen van de eigen pagina en "verlaten" alleen bij het weggaan.
    const result = buildDoc(pagina('', ''), '', '');
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("type: 'eigen'");
    expect(interceptor).toContain("window.addEventListener('pagehide', function() {");
    expect(interceptor).toContain("type: 'verlaten'");
  });

  it('houdt een anker en een lege href binnen het voorbeeld', () => {
    // about:srcdoc erft de basis-URL van de les, dus href="#" laadde de hele
    // lessite in het voorbeeld (css-selectors gebruikt href="#" in zijn
    // menu) en href="" ook, terwijl de les zegt dat die de pagina herlaadt.
    const result = buildDoc(pagina('', ''), '', '');
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("closest('a[href]')");
    expect(interceptor).toContain(
      "if (href === '') { e.preventDefault(); window.location.reload(); return; }",
    );
    expect(interceptor).toContain('scrollIntoView()');
  });

  it('zet de id van het veld in elk bericht', () => {
    // De les herkent zijn eigen voorbeeld aan deze id, niet aan e.source:
    // na een navigatie naar een andere site wisselt Chromium de iframe van
    // proces en komt het bericht van pagehide van een "ander" window.
    const result = buildDoc(pagina('', ''), '', 'console.log(1)', 'veld-7');
    expect(result).toContain(`var veld = "veld-7";`);
    const berichten = result.match(/postMessage\(\{[^}]*\}/g) ?? [];
    expect(berichten.length).toBeGreaterThanOrEqual(5);
    expect(berichten.filter((b) => !b.includes('veld'))).toEqual([]);
  });

  it('meldt de hoogte van de inhoud aan de pagina eromheen', () => {
    const result = buildDoc(pagina('', ''), '', '');
    expect(result).toContain("type: 'height'");
    expect(result.indexOf("type: 'height'")).toBeLessThan(result.indexOf('</head>'));
  });
});

describe('buildDoc — stylesheet', () => {
  it.each([
    '<link rel="stylesheet" href="style.css">',
    "<link href='style.css' rel='stylesheet'>",
    '<link rel="stylesheet" href="style.css" />',
  ])('zet %s om in een <style>-blok met de CSS-tab', (link) => {
    const result = buildDoc(pagina(link, ''), CSS, '');
    expect(result).toContain(`<style>\n${CSS}\n</style>`);
    expect(result).not.toContain('<link');
  });

  it('vervangt alleen de eerste stylesheet-link', () => {
    const result = buildDoc(
      pagina('<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="b.css">', ''),
      CSS,
      '',
    );
    expect(result).toContain(`<style>\n${CSS}\n</style><link rel="stylesheet" href="b.css">`);
  });

  it('laat de CSS weg als er geen stylesheet-link is', () => {
    const result = buildDoc(pagina('', '<p></p>'), CSS, '');
    expect(result).not.toContain(CSS);
  });
});

describe('buildDoc — script', () => {
  it.each([
    '<script src="script.js"></script>',
    '<script src="script.js" defer></script>',
    "<script src='script.js'></script>",
    '<script src="script.js" />',
  ])('vervangt %s door de JS-tab in een blok vlak vóór </body>', (tag) => {
    const html = pagina(tag, '<p id="x"></p>');
    const result = buildDoc(html, '', JS);
    expect(result).not.toContain('src=');
    expect(result).toContain(
      `<script data-script-js>\n{document.currentScript.setAttribute('data-loopt', '');\n${JS}\n}\n</script>`,
    );
    expect(result.indexOf(JS)).toBeGreaterThan(result.indexOf('<p id="x"></p>'));
    expect(result).toContain('</script>\n</body>');
  });

  // Eerst stond de JavaScript in `try { … } catch`. Een vergeten accolade
  // gaf dan "Unexpected token 'catch'" en een accolade te veel "Missing catch
  // or finally after try": meldingen over code die de leerling niet schreef.
  it('zet geen try om de JavaScript: een accolade vergeten geeft de eigen melding', () => {
    const result = buildDoc(pagina('', ''), '', JS);
    expect(result).not.toContain('\ntry {\n');
    expect(result).not.toContain('} catch (e) {\n');
    const meldt = (js: string) => {
      const script = buildDoc(pagina('', ''), '', js).split('<script data-script-js>')[1];
      try {
        new Function(script.slice(0, script.indexOf('</script>')));
      } catch (e) {
        return (e as Error).message;
      }
      return '';
    };
    expect(meldt('function f() {\n  console.log(1);\n')).not.toContain('catch');
    expect(meldt('function f() {\n}\n}\nlet x = 1;')).toBe("Unexpected token '}'");
    expect(meldt("console.log('Hoi';")).toBe('missing ) after argument list');
    expect(meldt('let x = 1;\nfunction f() { return x; }')).toBe('');
  });

  it('een fout bij het laden van script.js staat in de console én rood in de pagina', () => {
    const result = buildDoc(pagina('', ''), '', JS);
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain('pre.textContent = melding;');
    expect(interceptor).toContain('document.body.prepend(pre);');
  });

  // Het rode vak komt alleen als het script liep. Kon de browser het niet
  // lezen (een haakje vergeten), dan draaide er niets, en stond er ook eerst
  // niets in de pagina. Aan de soort is dat niet te zien: JSON.parse en
  // new RegExp gooien bij het draaien ook een SyntaxError, en die kreeg met
  // de try wel het vak.
  it('het script zegt met zijn eerste opdracht dat het loopt', () => {
    const result = buildDoc(pagina('', ''), '', JS);
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("!script.hasAttribute('data-loopt')");
    expect(interceptor).not.toContain("=== 'SyntaxError'");
    // Op de regel van de accolade: de code van de leerling begint op de
    // regel erna, en de browser telt zijn regels vanaf daar.
    const blok = result.split('<script data-script-js>\n')[1];
    expect(blok.split('\n')[0]).toBe("{document.currentScript.setAttribute('data-loopt', '');");
    expect(blok.split('\n')[1]).toBe(JS);
  });

  it('een fout heet in de console in elke browser hetzelfde: met Uncaught en de soort', () => {
    // De lessen citeren "JavaScript fout: Uncaught TypeError: …". Chromium
    // zet "Uncaught" en de soort in de tekst van het event, Firefox en Safari
    // niet; uit de fout zelf is de regel overal gelijk.
    const melding = new Function('f', 'm', `return ${FOUT_MELDING};`);
    let fout: unknown;
    try {
      (null as unknown as { classList: unknown }).classList;
    } catch (e) {
      fout = e;
    }
    expect(melding(fout, 'TypeError: iets anders')).toMatch(
      /^JavaScript fout: Uncaught TypeError: Cannot read properties of null/,
    );
    expect(melding(new ReferenceError('namen is not defined'), '')).toBe(
      'JavaScript fout: Uncaught ReferenceError: namen is not defined',
    );
    // Een `throw 'stop'` gooit geen Error: dan de tekst van het event.
    expect(melding('stop', 'Uncaught stop')).toBe('JavaScript fout: Uncaught stop');
    expect(melding(null, 'Script error.')).toBe('JavaScript fout: Script error.');
  });

  it('meldt een fout ook als eigen bericht, voor de melding boven het veld', () => {
    const result = buildDoc(pagina('', ''), '', JS, 'veld-3');
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("type: 'fout',");
    // Met het bestand van het event erbij: de regel telt alleen als hij
    // over dit document gaat (fout.ts).
    expect(interceptor).toContain('meldFout(f === null ? m : f, e.lineno, e.filename);');
    expect(interceptor).toContain('meldFout(r, null, null);');
  });

  // Bij een afgewezen promise stond de soort niet in de console, terwijl de
  // les zegt dat die er altijd staat en de melding boven het veld hem toont.
  it('een afgewezen promise heet in de console zoals in de browser: met de soort', () => {
    const result = buildDoc(pagina('', ''), '', '');
    const interceptor = result.slice(0, result.indexOf('</script>'));
    expect(interceptor).toContain("'JavaScript fout: Uncaught (in promise) ' + soort +");
    expect(interceptor).toContain("r.name ? r.name + ': ' : ''");
  });

  it('plakt het script achteraan als er geen </body> is', () => {
    const result = buildDoc('<p></p>', '', JS);
    expect(result.indexOf(JS)).toBeGreaterThan(result.indexOf('<p></p>'));
    expect(result.trimEnd().endsWith('</script>')).toBe(true);
  });

  it('laat de placeholder staan en voegt niets in zonder JS', () => {
    const html = pagina('', '<script src="script.js"></script>');
    const result = buildDoc(html, '', '   \n');
    expect(result).toContain('<script src="script.js"></script>');
    expect(result).not.toContain('<script data-script-js>');
  });

  it('laat een script met een andere bestandsnaam met rust', () => {
    const html = pagina('', '<script src="ander.js"></script>');
    const result = buildDoc(html, '', JS);
    expect(result).toContain('<script src="ander.js"></script>');
    expect(result).toContain(JS);
  });
});
