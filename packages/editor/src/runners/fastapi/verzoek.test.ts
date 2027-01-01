import { describe, expect, it } from 'vitest';
import {
  type Antwoord,
  adresVoor,
  antwoordSoort,
  browserHint,
  endpointBij,
  endpointsUit,
  foutTekst,
  heeftQuery,
  isAndereSite,
  isBestandZonderEndpoint,
  logRegel,
  metBody,
  metQuery,
  mooieJson,
  padVan,
  soortVan,
  statusNaam,
  statusSoort,
  statusUitleg,
  volgAdres,
  voorbeeld,
} from './verzoek';

// Het schema zoals FastAPI 0.116 het geeft voor het startproject van de IDE
// (ingekort tot wat het paneel leest). fastapi-in-pyodide.test.ts haalt het
// echte schema uit een echte app.
const SCHEMA = {
  openapi: '3.1.0',
  paths: {
    '/': { get: { summary: 'Root', responses: {} } },
    '/boeken': {
      get: {
        summary: 'Alle Boeken',
        parameters: [
          {
            name: 'gelezen',
            in: 'query',
            required: false,
            schema: { anyOf: [{ type: 'boolean' }, { type: 'null' }], title: 'Gelezen' },
          },
        ],
      },
      post: {
        summary: 'Nieuw Boek',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Boek' } } },
        },
      },
    },
    '/boeken/{nummer}': {
      get: {
        summary: 'Een Boek',
        parameters: [{ name: 'nummer', in: 'path', required: true, schema: { type: 'integer' } }],
      },
    },
    '/bericht': {
      post: {
        requestBody: {
          required: true,
          content: {
            'application/x-www-form-urlencoded': {
              schema: { $ref: '#/components/schemas/Body_bericht' },
            },
          },
        },
      },
    },
    '/upload': {
      post: {
        requestBody: {
          content: { 'multipart/form-data': { schema: { type: 'object', properties: {} } } },
        },
      },
    },
    '/zoek': {
      get: {
        parameters: [
          { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'max', in: 'query', required: false, schema: { type: 'integer', default: 10 } },
        ],
      },
    },
  },
  components: {
    schemas: {
      Body_bericht: {
        type: 'object',
        required: ['naam'],
        properties: {
          naam: { type: 'string', title: 'Naam' },
          leeftijd: { type: 'integer', title: 'Leeftijd', default: 12 },
        },
      },
      Boek: {
        type: 'object',
        title: 'Boek',
        required: ['titel'],
        properties: {
          titel: { type: 'string', title: 'Titel' },
          gelezen: { type: 'boolean', title: 'Gelezen', default: false },
        },
      },
    },
  },
};

const antwoord = (deel: Partial<Antwoord>): Antwoord => ({
  status: 200,
  headers: [],
  ms: 1,
  bytes: 2,
  tekst: '{}',
  ...deel,
});

describe('endpointsUit', () => {
  const endpoints = endpointsUit(SCHEMA);

  it('geeft de endpoints in de volgorde van de app', () => {
    expect(endpoints.map((e) => `${e.methode} ${e.pad}`)).toEqual([
      'GET /',
      'GET /boeken',
      'POST /boeken',
      'GET /boeken/{nummer}',
      'POST /bericht',
      'POST /upload',
      'GET /zoek',
    ]);
  });

  it('een endpoint met Form krijgt zijn velden, een per regel', () => {
    const bericht = endpoints.find((e) => e.pad === '/bericht');
    expect(bericht?.bodySoort).toBe('formulier');
    expect(bericht?.body).toBe('naam=tekst\nleeftijd=12');
  });

  it('een upload heeft geen body die het paneel kan sturen', () => {
    const upload = endpoints.find((e) => e.pad === '/upload');
    expect(upload).toMatchObject({ bodySoort: 'bestand', body: null });
  });

  it('noemt een parameter met zijn type uit Python', () => {
    expect(endpoints[1].parameters).toEqual([
      { naam: 'gelezen', plek: 'query', verplicht: false, soort: 'bool', voorbeeld: 'true' },
    ]);
    expect(endpoints[3].parameters).toEqual([
      { naam: 'nummer', plek: 'path', verplicht: true, soort: 'int', voorbeeld: '1' },
    ]);
  });

  it('maakt een body uit het model, met de standaardwaarden', () => {
    expect(JSON.parse(endpoints[2].body ?? '')).toEqual({ titel: 'tekst', gelezen: false });
    expect(endpoints[2].bodySoort).toBe('json');
    expect(endpoints[0]).toMatchObject({ body: null, bodySoort: null });
  });

  it('een app zonder schema heeft geen endpoints', () => {
    expect(endpointsUit(null)).toEqual([]);
    expect(endpointsUit({ paths: null })).toEqual([]);
  });
});

describe('soortVan en voorbeeld', () => {
  it('noemt een keuze en een model bij hun naam', () => {
    expect(soortVan({ anyOf: [{ type: 'string' }, { type: 'null' }] })).toBe('str');
    expect(soortVan({ anyOf: [{ type: 'string' }, { type: 'integer' }] })).toBe('str | int');
    expect(soortVan({ $ref: '#/components/schemas/Boek' }, SCHEMA)).toBe('Boek');
    expect(soortVan({ enum: ['rood', 'blauw'] })).toBe('"rood" | "blauw"');
  });

  it('een model dat naar zichzelf wijst, loopt niet eindeloos door', () => {
    const wortel = {
      components: {
        schemas: {
          Map: {
            type: 'object',
            properties: { mappen: { type: 'array', items: { $ref: '#/components/schemas/Map' } } },
          },
        },
      },
    };
    expect(voorbeeld({ $ref: '#/components/schemas/Map' }, wortel)).toEqual({ mappen: [] });
  });
});

describe('een voorbeeld bij een schema met een verwijzing', () => {
  const wortel = {
    components: { schemas: { Kleur: { type: 'string', enum: ['rood', 'blauw'], title: 'Kleur' } } },
  };

  it('de standaardwaarde naast een $ref telt: kleur: Kleur = Kleur.blauw', () => {
    expect(voorbeeld({ $ref: '#/components/schemas/Kleur', default: 'blauw' }, wortel)).toBe(
      'blauw',
    );
    expect(voorbeeld({ $ref: '#/components/schemas/Kleur' }, wortel)).toBe('rood');
  });

  it('een allOf met één verwijzing is die verwijzing', () => {
    const schema = { allOf: [{ $ref: '#/components/schemas/Kleur' }], default: 'blauw' };
    expect(voorbeeld(schema, wortel)).toBe('blauw');
    expect(voorbeeld({ allOf: [{ $ref: '#/components/schemas/Kleur' }] }, wortel)).toBe('rood');
    expect(soortVan({ allOf: [{ $ref: '#/components/schemas/Kleur' }] }, wortel)).toBe(
      '"rood" | "blauw"',
    );
  });

  it('een tuple heeft in elk vak een waarde van zijn eigen soort', () => {
    // punt: tuple[int, int] werd [null], en dat weigert de app met 422.
    const schema = {
      type: 'array',
      prefixItems: [{ type: 'integer' }, { type: 'string' }],
      minItems: 2,
      maxItems: 2,
    };
    expect(voorbeeld(schema)).toEqual([1, 'tekst']);
  });
});

describe('een voorbeeld dat de app niet meteen weigert', () => {
  it('volgt de vorm van een datum en de grenzen van Field', () => {
    expect(voorbeeld({ type: 'string', format: 'date' })).toBe('2026-01-31');
    expect(voorbeeld({ type: 'string', format: 'date-time' })).toBe('2026-01-31T12:00:00');
    expect(voorbeeld({ type: 'integer', minimum: 12 })).toBe(12);
    expect(voorbeeld({ type: 'integer', exclusiveMinimum: 12 })).toBe(13);
    expect(voorbeeld({ type: 'integer', maximum: 0 })).toBe(0);
    expect(voorbeeld({ type: 'string', minLength: 8 })).toBe('tekstxxx');
    expect(voorbeeld({ type: 'string', maxLength: 3 })).toBe('tek');
  });

  it('een lijst als query-parameter is één waarde in het adres', () => {
    const [e] = endpointsUit({
      paths: {
        '/zoek': {
          get: {
            parameters: [
              {
                name: 'ids',
                in: 'query',
                required: true,
                schema: { type: 'array', items: { type: 'integer' } },
              },
            ],
          },
        },
      },
    });
    expect(adresVoor(e)).toBe('/zoek?ids=1');
  });
});

describe('het adres', () => {
  const endpoints = endpointsUit(SCHEMA);

  it('vult het pad in en zet een verplichte query-parameter erachter', () => {
    expect(adresVoor(endpoints[3])).toBe('/boeken/1');
    // De parameter die mag, zet de leerling er zelf bij.
    expect(adresVoor(endpoints[1])).toBe('/boeken');
    expect(adresVoor(endpoints[6])).toBe('/zoek?q=tekst');
  });

  it('metQuery zet een parameter erbij, één keer', () => {
    expect(metQuery('/boeken', 'gelezen', 'true')).toBe('/boeken?gelezen=true');
    expect(metQuery('/zoek?q=a', 'max', '10')).toBe('/zoek?q=a&max=10');
    expect(metQuery('/zoek?q=a', 'q', 'b')).toBe('/zoek?q=a');
    expect(metQuery('/zoek', 'q', 'twee woorden')).toBe('/zoek?q=twee%20woorden');
  });

  it('padVan leest wat de leerling typte', () => {
    expect(padVan('/boeken')).toBe('/boeken');
    expect(padVan('boeken/1 ')).toBe('/boeken/1');
    expect(padVan('')).toBe('/');
    // Het adres uit de les: de server ervoor is hier dezelfde app.
    expect(padVan('http://localhost:8000/boeken?gelezen=true')).toBe('/boeken?gelezen=true');
    expect(padVan('http://127.0.0.1:8000')).toBe('/');
    // De adresbalk van een browser laat http:// weg.
    expect(padVan('localhost:8000/boeken')).toBe('/boeken');
    expect(padVan('localhost:8000')).toBe('/');
    expect(padVan('localhostje')).toBe('/localhostje');
  });

  it('endpointBij vindt het endpoint van een adres', () => {
    expect(endpointBij(endpoints, 'GET', '/boeken/7')?.pad).toBe('/boeken/{nummer}');
    expect(endpointBij(endpoints, 'GET', '/boeken?gelezen=true')?.pad).toBe('/boeken');
    expect(endpointBij(endpoints, 'POST', '/boeken')?.methode).toBe('POST');
    expect(endpointBij(endpoints, 'DELETE', '/boeken')).toBeNull();
    expect(endpointBij(endpoints, 'GET', '/boeken/7/extra')).toBeNull();
  });

  it('maakt alleen van een bestand dat geen endpoint is een GET', () => {
    const api = { naam: 'app', endpoints };
    expect(isBestandZonderEndpoint(api, 'POST', '/static/formulier.html')).toBe(true);
    expect(isBestandZonderEndpoint(api, 'GET', '/static/formulier.html')).toBe(false);
    // Een pad zonder extensie is een route: een POST blijft een POST, ook als
    // het paneel hem niet kent (de leerling typt een endpoint dat hij net schreef).
    expect(isBestandZonderEndpoint(api, 'POST', '/inloggen')).toBe(false);
    expect(isBestandZonderEndpoint(api, 'DELETE', '/bericht/3')).toBe(false);
    // Zonder schema of met de handleiding uit kent het paneel de endpoints niet.
    expect(isBestandZonderEndpoint({ ...api, zonderSchema: true }, 'POST', '/a.html')).toBe(false);
    expect(isBestandZonderEndpoint({ ...api, verborgen: true }, 'POST', '/a.html')).toBe(false);
  });

  it('kiest zoals de app: het eerste endpoint dat past, in de volgorde van de code', () => {
    // Staat /boeken/{nummer} boven /boeken/nieuw, dan krijgt dat het verzoek
    // (en geeft de app 422). Het paneel markeerde eerst het andere.
    const twee = endpointsUit({
      paths: { '/boeken/{nummer}': { get: {} }, '/boeken/nieuw': { get: {} } },
    });
    expect(endpointBij(twee, 'GET', '/boeken/nieuw')?.pad).toBe('/boeken/{nummer}');
    const goed = endpointsUit({
      paths: { '/boeken/nieuw': { get: {} }, '/boeken/{nummer}': { get: {} } },
    });
    expect(endpointBij(goed, 'GET', '/boeken/nieuw')?.pad).toBe('/boeken/nieuw');
  });

  it('een vraagteken of een hekje in het adres', () => {
    // Alleen het eerste vraagteken scheidt het pad van de query.
    expect(metQuery('/zoek?q=hoe?', 'limit', '1')).toBe('/zoek?q=hoe?&limit=1');
    expect(heeftQuery('/zoek?q=hoe?&limit=2', 'limit')).toBe(true);
    // Wat na een # staat, stuurt een browser niet naar de server.
    expect(padVan('http://localhost:8000/boeken#top')).toBe('/boeken');
    expect(padVan('/boeken?soort=a#top')).toBe('/boeken?soort=a');
  });

  it('een pad-parameter met :path slikt ook schuine strepen', () => {
    // @app.get("/bestanden/{pad:path}") staat in het schema als
    // /bestanden/{pad}: welk vak ruim is, zegt de app erbij.
    const lijst = endpointsUit(
      { paths: { '/boeken/{nummer}': { get: {} }, '/bestanden/{pad}': { get: {} } } },
      { '/bestanden/{pad}': ['pad'] },
    );
    expect(endpointBij(lijst, 'GET', '/bestanden/a/b.txt')?.pad).toBe('/bestanden/{pad}');
    expect(endpointBij(lijst, 'GET', '/boeken/3')?.pad).toBe('/boeken/{nummer}');
    expect(endpointBij(lijst, 'GET', '/boeken/3/extra')).toBeNull();
  });

  it('heeftQuery kijkt naar de naam, ook met vreemde tekens erin', () => {
    expect(heeftQuery('/zoek?q=a', 'q')).toBe(true);
    expect(heeftQuery('/zoek?qq=a', 'q')).toBe(false);
    // Een alias als ids[] of a(b brak eerst de reguliere expressie.
    expect(heeftQuery(metQuery('/zoek', 'ids[]', '1'), 'ids[]')).toBe(true);
    expect(heeftQuery('/zoek', 'a(b')).toBe(false);
  });
});

describe('metBody', () => {
  it('een GET stuurt geen body', () => {
    expect(metBody('GET', '/boeken', '{"titel": "x"}')).toEqual({
      verzoek: { methode: 'GET', pad: '/boeken' },
    });
  });

  it('een POST stuurt de body als JSON', () => {
    expect(metBody('POST', '/boeken', ' {"titel": "x"} ')).toEqual({
      verzoek: {
        methode: 'POST',
        pad: '/boeken',
        headers: [['content-type', 'application/json']],
        body: '{"titel": "x"}',
      },
    });
  });

  it('een body die geen JSON is, gaat niet weg, en de melding zegt wat er mis is', () => {
    const fout = (body: string) => {
      const uit = metBody('POST', '/boeken', body);
      return 'fout' in uit ? uit.fout : '';
    };
    // De drie fouten die een leerling uit Python meeneemt.
    expect(fout("{'titel': 'x'}")).toMatch(/^De body is geen geldige JSON\. JSON gebruikt dubbele/);
    expect(fout('{"titel": "x", "gelezen": True}')).toMatch(/true, false en null/);
    expect(fout('{"titel": "x", gelezen: true}')).toMatch(/naam van een veld tussen dubbele/);
    expect(fout('{"titel": "x",}')).toMatch(/geen komma staan na het laatste veld/);
    // Een woord in een tekst telt niet.
    expect(fout('{"titel": "True story" "x"}')).toMatch(/Controleer de aanhalingstekens/);
    // Ook niet tussen enkele aanhalingstekens: die zijn daar de fout.
    expect(fout("{'titel': 'True Grit'}")).toMatch(/JSON gebruikt dubbele/);
    // Een tekst die niet dicht is: de apostrof en het woord True erin zijn
    // niet wat er mis is.
    expect(fout('{"titel": "It\'s True}')).toMatch(/Er mist een dubbel aanhalingsteken/);
  });

  it('een adres van een andere site is geen pad', () => {
    expect(isAndereSite('https://www.google.nl/')).toBe(true);
    expect(isAndereSite('www.google.nl')).toBe(true);
    expect(isAndereSite('http://localhost:8000/boeken')).toBe(false);
    expect(isAndereSite('localhost:8000/boeken')).toBe(false);
    // Zo noemt de terminal van uvicorn de eigen server.
    expect(isAndereSite('http://0.0.0.0:8000/boeken')).toBe(false);
    expect(padVan('http://0.0.0.0:8000/boeken')).toBe('/boeken');
    expect(isAndereSite('/boeken')).toBe(false);
    expect(isAndereSite('boeken')).toBe(false);
  });

  it('een formulier is een veld per regel, en de waarden gaan gecodeerd mee', () => {
    expect(metBody('POST', '/bericht', 'naam=Sam\n\ntekst=1 + 1 = 2 & meer', 'formulier')).toEqual({
      verzoek: {
        methode: 'POST',
        pad: '/bericht',
        headers: [['content-type', 'application/x-www-form-urlencoded']],
        body: 'naam=Sam&tekst=1+%2B+1+%3D+2+%26+meer',
      },
    });
  });

  it('spaties om het is-teken horen niet bij de waarde', () => {
    const uit = metBody('POST', '/bericht', 'naam = Sam', 'formulier');
    expect('verzoek' in uit && uit.verzoek.body).toBe('naam=Sam');
  });

  it('een regel zonder is-teken is geen veld', () => {
    const uit = metBody('POST', '/bericht', 'naam=Sam\nHallo', 'formulier');
    expect('fout' in uit && uit.fout).toMatch(/Dit is er geen: Hallo/);
  });

  it('een POST zonder body mag', () => {
    expect(metBody('DELETE', '/boeken/1', '')).toEqual({
      verzoek: { methode: 'DELETE', pad: '/boeken/1' },
    });
  });
});

describe('het antwoord', () => {
  it('een statuscode heeft zijn naam en zijn groep', () => {
    expect(statusNaam(200)).toBe('200 OK');
    expect(statusNaam(422)).toBe('422 Unprocessable Content');
    expect(statusNaam(599)).toBe('599');
    expect([200, 307, 404, 500].map(statusSoort)).toEqual(['goed', 'verder', 'verzoek', 'server']);
  });

  it('de 404 van FastAPI krijgt een zin, die van de leerling niet', () => {
    // raise HTTPException(status_code=404, detail="Dat boek staat niet in de
    // lijst") kreeg de uitleg "Op dit adres staat geen endpoint", terwijl het
    // endpoint er is en doet wat de les wil laten zien.
    const met = (status: number, tekst: string) => statusUitleg(antwoord({ status, tekst }));
    expect(met(404, '{"detail":"Not Found"}')).toMatch(/geen endpoint/);
    expect(met(404, '{"detail":"Dat boek staat niet in de lijst"}')).toBeNull();
    expect(met(405, '{"detail":"Method Not Allowed"}')).toMatch(/niet met deze methode/);
    expect(met(405, '{"detail":"Mag niet"}')).toBeNull();
    expect(met(422, '{}')).toBeTruthy();
    // Een 500 die de leerling zelf teruggeeft, is geen fout in zijn code:
    // "De melding staat in de uitvoer" klopt alleen als er een melding is.
    expect(met(500, '{"detail":"Kapot"}')).toBeNull();
    const metFout = antwoord({ status: 500, tekst: 'Internal Server Error' });
    metFout.fout = { tekst: 'ZeroDivisionError', bestand: null, regel: 3, functie: 'deel' };
    expect(statusUitleg(metFout)).toMatch(/De melding staat in de uitvoer/);
    expect(met(200, '{}')).toBeNull();
    expect(statusUitleg(antwoord({ status: 504, afgebroken: 10 }))).toMatch(/geen antwoord/);
  });

  it('herkent de soort aan het content-type', () => {
    const met = (soort: string, deel: Partial<Antwoord> = {}) =>
      antwoordSoort(antwoord({ headers: [['Content-Type', soort]], ...deel }));
    expect(met('application/json')).toBe('json');
    expect(met('text/html; charset=utf-8')).toBe('html');
    expect(met('image/png', { tekst: undefined, base64: 'AAAA' })).toBe('beeld');
    expect(met('text/plain; charset=utf-8')).toBe('tekst');
    expect(met('application/pdf', { tekst: undefined, base64: 'AAAA' })).toBe('anders');
    expect(met('application/json', { bytes: 0, tekst: '' })).toBe('leeg');
  });

  it('mooieJson toont wat de app stuurde: de volgorde en de getallen blijven', () => {
    // JSON.parse en weer schrijven zette "2" vóór "10", maakte van 1.0 een 1
    // en rondde een groot getal af.
    const ruw =
      '{"10":"a","2":"b","prijs":1.0,"groot":12345678901234567890,"leeg":{},"lijst":[],"t":"a,b:{c}\\"d"}';
    expect(mooieJson(ruw)).toBe(
      [
        '{',
        '  "10": "a",',
        '  "2": "b",',
        '  "prijs": 1.0,',
        '  "groot": 12345678901234567890,',
        '  "leeg": {},',
        '  "lijst": [],',
        '  "t": "a,b:{c}\\"d"',
        '}',
      ].join('\n'),
    );
  });

  it('mooieJson springt in, en laat staan wat geen JSON is', () => {
    expect(mooieJson('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(mooieJson('Internal Server Error')).toBe('Internal Server Error');
  });

  it('volgAdres geeft het pad van een redirect binnen de app', () => {
    const naar = (location: string, status = 307) =>
      volgAdres(antwoord({ status, headers: [['location', location]] }));
    expect(naar('/boeken')).toBe('/boeken');
    // FastAPI stuurt /boeken/ door naar het volle adres.
    expect(naar('http://localhost:8000/boeken')).toBe('/boeken');
    expect(naar('https://example.com/')).toBeNull();
    expect(naar('/boeken', 200)).toBeNull();
    // Een relatief adres hangt af van waar je was.
    const vanaf = (location: string, pad: string) =>
      volgAdres(antwoord({ status: 303, headers: [['location', location]] }), pad);
    expect(vanaf('../lijst', '/boeken/1/bewerk')).toBe('/boeken/lijst');
    expect(vanaf('?pagina=2', '/boeken')).toBe('/boeken?pagina=2');
    expect(volgAdres(antwoord({ status: 307 }))).toBeNull();
  });
});

describe('de uitvoer bij een verzoek', () => {
  it('logt het verzoek met zijn statuscode', () => {
    expect(logRegel({ methode: 'GET', pad: '/boeken/9' }, 404)).toBe(
      'GET /boeken/9 → 404 Not Found\n',
    );
  });

  it('noemt de regel van een fout in het startbestand of een ander bestand', () => {
    const fout = { tekst: 'KeyError: 3', bestand: null, regel: 12, functie: 'een_boek' };
    expect(foutTekst(fout, 'main.py')).toBe(
      'Fout op regel 12 van main.py (in een_boek)\nKeyError: 3\n',
    );
    expect(foutTekst({ ...fout, bestand: 'data/opslag.py' }, 'main.py')).toContain(
      'van data/opslag.py',
    );
    expect(foutTekst({ ...fout, regel: null }, 'main.py')).toBe('KeyError: 3\n');
  });
});

describe('browserHint', () => {
  it('noemt een pakket dat er niet is bij zijn naam', () => {
    expect(browserHint("ModuleNotFoundError: No module named 'requests'")).toMatch(
      /geen pakket requests/,
    );
  });

  it('zegt bij een TestClient waarom hij niet start', () => {
    expect(browserHint("RuntimeError: can't start new thread")).toMatch(/TestClient/);
  });

  it('een gewone fout krijgt geen zin', () => {
    expect(browserHint("NameError: name 'x' is not defined")).toBeNull();
  });
});
