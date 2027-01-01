import { describe, expect, it } from 'vitest';
import { type Pot, bewaarCookies, cookieHeader, httpOnlyNamen, metCookies } from './cookies';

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
    const pot: Pot = new Map([['naam', { waarde: 'Sam', httpOnly: false, tot: null }]]);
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

// Een doorloop van de route Veiligheid in de editor: de pot hield zich niet
// aan de regels van de browser, en wat de les laat zien gebeurde niet.
describe('de regels van de browser', () => {
  it('SameSite=None zonder Secure gooit de browser weg, met Secure niet', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [
      ['set-cookie', 'a=1; SameSite=None'],
      ['set-cookie', 'b=2; SameSite=None; Secure'],
    ]);
    expect(cookieHeader(pot)).toBe('b=2');
  });

  it('een cookie met Max-Age of Expires verloopt ook als die tijd voorbij is', () => {
    const pot: Pot = new Map();
    const nu = Date.parse('2026-12-11T10:00:00Z');
    bewaarCookies(
      pot,
      [
        ['set-cookie', 'kort=1; Max-Age=60'],
        ['set-cookie', 'datum=2; Expires=Fri, 11 Dec 2026 10:05:00 GMT'],
        ['set-cookie', 'sessie=3'],
      ],
      false,
      nu,
    );
    expect(cookieHeader(pot, false, nu + 30_000)).toBe('kort=1; datum=2; sessie=3');
    expect(cookieHeader(pot, false, nu + 120_000)).toBe('datum=2; sessie=3');
    expect(cookieHeader(pot, false, nu + 600_000)).toBe('sessie=3');
  });

  it('Max-Age gaat voor Expires', () => {
    const pot: Pot = new Map();
    const nu = Date.parse('2026-12-11T10:00:00Z');
    bewaarCookies(
      pot,
      [['set-cookie', 'a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=60']],
      false,
      nu,
    );
    expect(cookieHeader(pot, false, nu)).toBe('a=1');
  });

  it('een script kan een HttpOnly-cookie niet zetten, overschrijven of weghalen', () => {
    const pot: Pot = new Map();
    bewaarCookies(pot, [['set-cookie', 'sessie_id=geheim; HttpOnly']]);
    expect(httpOnlyNamen(pot)).toEqual(['sessie_id']);
    bewaarCookies(pot, [['set-cookie', 'sessie_id=van-het-script']], true);
    bewaarCookies(pot, [['set-cookie', 'sessie_id=; Max-Age=0']], true);
    bewaarCookies(pot, [['set-cookie', 'nep=1; HttpOnly']], true);
    expect(cookieHeader(pot)).toBe('sessie_id=geheim');
    // Een gewone cookie mag een script wel zetten.
    bewaarCookies(pot, [['set-cookie', 'thema=donker']], true);
    expect(cookieHeader(pot, true)).toBe('thema=donker');
  });
});
