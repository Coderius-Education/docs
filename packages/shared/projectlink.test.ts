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
    expect(leesProjectHash(hash, ['fastapi'])).toEqual(project);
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
});
