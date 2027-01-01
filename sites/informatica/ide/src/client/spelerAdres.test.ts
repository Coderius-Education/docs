import { describe, expect, it } from 'vitest';
import { spelerAdres } from './spelerAdres';

// Op ide.coderius.nl staat de spelerpagina van play niet. Een pad op de eigen
// host kwam daar uit op informatica.coderius.nl, en de editor stuurde zijn
// berichten dan naar ide.coderius.nl: "Failed to execute 'postMessage' on
// 'DOMWindow': The target origin provided ('https://ide.coderius.nl') does
// not match the recipient window's origin ('https://informatica.coderius.nl')".
describe('waar de IDE de speler van play zoekt', () => {
  it('op de vak-host, een preview en localhost: het pad op de eigen host', () => {
    expect(spelerAdres('https://informatica.coderius.nl')).toBe('/play/speler');
    expect(spelerAdres('https://claude-x--informatica.preview.coderius.nl')).toBe('/play/speler');
    expect(spelerAdres('http://localhost:3000')).toBe('/play/speler');
    expect(spelerAdres('')).toBe('/play/speler');
  });

  it('op het oude subdomein: het volle adres op de vak-host', () => {
    expect(spelerAdres('https://ide.coderius.nl')).toBe(
      'https://informatica.coderius.nl/play/speler',
    );
    expect(spelerAdres('http://ide.localtest.me:8080')).toBe(
      'http://informatica.localtest.me:8080/play/speler',
    );
  });
});
