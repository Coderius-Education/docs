import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { editorAdres } from '../theme/CodeBlock/adres';
import { getoond, isHeleApp, titelVan } from './projecten';

// De link "Open in de editor" neemt de templates en bestanden mee die de route
// tot dan toe liet maken. Wat de leerling niet in zijn project zet (een
// kapotte versie onder Er gaat iets mis, een antwoord), telt niet mee.

describe('welke bestanden een les laat zien', () => {
  const les = [
    '# 4.2 Een formulier',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<!DOCTYPE html>',
    '<p>{{ naam }}</p>',
    '```',
    '<details>',
    '<summary>Antwoord</summary>',
    '<Bestand pad="templates/antwoord.html" />',
    '```html',
    '<p>antwoord</p>',
    '```',
    '</details>',
    '<details><summary>Zo ziet je `templates/groet.html` er nu uit</summary>',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<!DOCTYPE html>',
    '<p>Hoi {{ naam }}</p>',
    '```',
    '</details>',
    '## Er gaat iets mis',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<p>{{ naam }</p>',
    '```',
    '## Opdrachten',
    '{/* bestand: static/js/app.js */}',
    '```js',
    'let x = 1;',
    '```',
  ].join('\n');

  it('telt de hoofdtekst en een uitklapblok Zo ziet je …, niet een antwoord, een fout of een opdracht', () => {
    expect(getoond(les).map((b) => [b.pad, b.hoofdtekst])).toEqual([
      ['templates/groet.html', true],
      ['templates/antwoord.html', false],
      ['templates/groet.html', true],
      ['templates/groet.html', false],
      ['static/js/app.js', false],
    ]);
  });

  it('een codeblok zonder pad erboven telt niet', () => {
    expect(getoond('Tekst\n```html\n<p>x</p>\n```\n')).toEqual([]);
  });
});

describe('een hele app', () => {
  it('heeft de import en de app', () => {
    expect(isHeleApp('from fastapi import FastAPI\n\napp = FastAPI()\n')).toBe(true);
    expect(isHeleApp('from fastapi import FastAPI, Form\napp = FastAPI(docs_url=None)\n')).toBe(
      true,
    );
    // Een regel die laat zien wat er verandert, of een losse endpoint.
    expect(isHeleApp('app = FastAPI(docs_url=None, redoc_url=None)\n')).toBe(false);
    expect(isHeleApp('@app.get("/")\ndef home():\n    return 1\n')).toBe(false);
  });

  it('de titel komt uit de kop van de les', () => {
    expect(titelVan('---\ntitle: x\n---\n# 2.1 HTML tonen {#html}\n')).toBe('2.1 HTML tonen');
    expect(titelVan('# Een `Form` lezen\n')).toBe('Een Form lezen');
  });
});

describe('het adres van de link', () => {
  it('wijst naar de Online Editor, met het project in het #-deel', () => {
    expect(editorAdres('{2-3} ide=#project=abc')).toBe('/ide/#project=abc');
    expect(editorAdres('{2-3}')).toBeNull();
    expect(editorAdres(undefined)).toBeNull();
  });

  it('opent elke keer in hetzelfde tabblad, niet in een nieuw', () => {
    // Met target="_blank" laadde elk tabblad Python en FastAPI opnieuw. Met
    // een vaste naam komt een tweede link in de editor die al open staat
    // (luisterNaarLinks in de editor opent dan het project).
    const bron = readFileSync(new URL('../theme/CodeBlock/index.tsx', import.meta.url), 'utf8');
    expect(bron).toContain('target={EDITOR_TAB}');
    expect(bron).not.toMatch(/_blank|noopener/);
  });
});
