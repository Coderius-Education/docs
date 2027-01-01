import { describe, expect, it } from 'vitest';
import { MAX_BESTANDEN, leesProjectHash, maakProjectHash } from './projectlink';

// Een project in een link naar de Online Editor (fullstack -> IDE). Een link
// kan van iedereen komen: wat niet precies klopt, opent geen project.
const project = {
  naam: 'Een formulier versturen',
  runnerId: 'fastapi',
  entry: 'main.py',
  files: { 'main.py': 'print("é ✓")\n', 'templates/groet.html': '<p>{{ naam }}</p>\n' },
};

describe('een project in een link', () => {
  it('komt heel terug, ook met tekens buiten ASCII', () => {
    const hash = maakProjectHash(project);
    expect(hash.startsWith('#project=')).toBe(true);
    expect(leesProjectHash(hash, ['fastapi'])).toEqual({ ...project, open: 'main.py', haal: {} });
  });

  it('heeft geen spatie: hij staat in de metastring van een codeblok', () => {
    expect(maakProjectHash(project)).not.toMatch(/\s/);
  });

  it('opent niets bij een ander #-deel, een onbekende runner of kapotte inhoud', () => {
    expect(leesProjectHash('#uitleg', ['fastapi'])).toBeNull();
    expect(leesProjectHash(maakProjectHash(project), ['python'])).toBeNull();
    expect(leesProjectHash('#project=%%%', ['fastapi'])).toBeNull();
    expect(leesProjectHash(`#project=${btoa('geen json')}`, ['fastapi'])).toBeNull();
  });

  it('weigert een pad buiten het project, een startbestand dat er niet is en te veel bestanden', () => {
    const met = (files: Record<string, string>, entry = 'main.py') =>
      leesProjectHash(maakProjectHash({ ...project, entry, files }), ['fastapi']);
    expect(met({ 'main.py': '', '../geheim.py': '' })).toBeNull();
    expect(met({ 'main.py': '', '/etc/passwd': '' })).toBeNull();
    expect(met({ 'app.py': '' })).toBeNull();
    const veel = Object.fromEntries(
      Array.from({ length: MAX_BESTANDEN + 1 }, (_, i) => [`b${i}.py`, '']),
    );
    expect(met({ ...veel, 'main.py': '' })).toBeNull();
  });

  it('kan een ander bestand dan het startbestand openen, als het in het project staat', () => {
    // Een script uit Veiligheid (bezoeker.py) draait naast de app: de editor
    // laat het script zien, zodat de knop Draai bezoeker.py er meteen staat.
    const files = { 'main.py': 'app = 1\n', 'bezoeker.py': 'import httpx\n' };
    const hash = maakProjectHash({ ...project, files, open: 'bezoeker.py' });
    expect(leesProjectHash(hash, ['fastapi'])?.open).toBe('bezoeker.py');
    expect(
      leesProjectHash(maakProjectHash({ ...project, files, open: 'weg.py' }), ['fastapi']),
    ).toBeNull();
  });

  it('weigert een startbestand of open bestand dat alleen in het prototype bestaat', () => {
    // Met `in` kwam entry: "toString" erdoor; de editor las dan een functie als
    // code en crashte bij elk volgend bezoek, want dit was het nieuwste project.
    const files = { 'main.py': '' };
    for (const naam of ['toString', 'constructor', '__proto__', 'valueOf']) {
      expect(
        leesProjectHash(maakProjectHash({ ...project, files, entry: naam }), ['fastapi']),
      ).toBeNull();
      expect(
        leesProjectHash(maakProjectHash({ ...project, files, open: naam }), ['fastapi']),
      ).toBeNull();
    }
  });

  it('noemt een bibliotheek bij naam in plaats van hem mee te dragen', () => {
    const files = { 'main.py': 'app = 1\n' };
    const haal = { 'static/js/htmx.min.js': 'htmx' };
    expect(
      leesProjectHash(maakProjectHash({ ...project, files, haal }), ['fastapi'])?.haal,
    ).toEqual(haal);
    // Alleen een bekende bibliotheek, op een geldig pad, niet over een bestand heen.
    const met = (h: Record<string, string>, f: Record<string, string> = files) =>
      leesProjectHash(maakProjectHash({ ...project, files: f, haal: h }), ['fastapi']);
    expect(met({ 'static/js/x.js': 'jquery' })).toBeNull();
    expect(met({ 'static/js/x.js': 'toString' })).toBeNull();
    expect(met({ '../x.js': 'htmx' })).toBeNull();
    expect(met(haal, { ...files, 'static/js/htmx.min.js': 'eigen' })).toBeNull();
  });
});
