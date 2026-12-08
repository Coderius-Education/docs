import { describe, expect, it } from 'vitest';
import { type Pot, bewaarCookies, cookieHeader, metCookies } from './cookies';

// Inloggen uit de cursus Fullstack: POST /inloggen zet een cookie en stuurt
// door, GET / leest hem. In de editor kwam de cookie nooit terug bij de app.
describe('de cookies van de app', () => {
  it('bewaart wat Set-Cookie zet, en stuurt het bij het volgende verzoek mee', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [
      ['content-type', 'text/html'],
      ['set-cookie', 'naam=Sam; Max-Age=2592000; Path=/; SameSite=lax'],
      ['Set-Cookie', 'sessie_id=abc123; HttpOnly; Path=/'],
    ]);
    expect(cookieHeader(pot)).toBe('naam=Sam; sessie_id=abc123');
    expect(metCookies({ methode: 'GET', pad: '/' }, pot)).toEqual({
      methode: 'GET',
      pad: '/',
      headers: [['cookie', 'naam=Sam; sessie_id=abc123']],
    });
  });

  it('een lege pot verandert het verzoek niet, en een eigen Cookie-header blijft', () => {
    const verzoek = { methode: 'GET', pad: '/' };
    expect(metCookies(verzoek, new Map())).toBe(verzoek);
    const pot: Pot = new Map([['naam', { waarde: 'Sam', httpOnly: false }]]);
    const eigen = {
      methode: 'GET',
      pad: '/',
      headers: [['Cookie', 'naam=Kim']] as [string, string][],
    };
    expect(metCookies(eigen, pot)).toBe(eigen);
  });

  it('delete_cookie haalt de cookie weg: Max-Age=0 of een datum in het verleden', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [
      ['set-cookie', 'a=1'],
      ['set-cookie', 'b=2'],
      ['set-cookie', 'c=3'],
    ]);
    bewaarCookies(pot, [
      ['set-cookie', 'a=""; Max-Age=0; Path=/'],
      ['set-cookie', 'b=; expires=Thu, 01 Jan 1970 00:00:00 GMT'],
    ]);
    expect(cookieHeader(pot)).toBe('c=3');
  });

  it('een waarde met een is-teken blijft heel, en een nieuwe waarde vervangt de oude', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [['set-cookie', 'token=a=b=c; Path=/']]);
    bewaarCookies(pot, [['set-cookie', 'token=nieuw']]);
    expect(cookieHeader(pot)).toBe('token=nieuw');
  });

  it('een script in de pagina ziet een cookie met HttpOnly niet', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [
      ['set-cookie', 'thema=donker'],
      ['set-cookie', 'sessie_id=geheim; HttpOnly'],
    ]);
    expect(cookieHeader(pot, true)).toBe('thema=donker');
  });
});
