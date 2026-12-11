// Wat het paneel API van de FastAPI-runner weet en rekent, zonder React en
// zonder Python: de endpoints uit het OpenAPI-schema van de app, het adres en
// de body waarmee een verzoek begint, en hoe een antwoord heet.

/** Eén parameter van een endpoint, zoals het schema hem noemt. */
export interface Parameter {
  naam: string;
  plek: 'path' | 'query' | 'header' | 'cookie';
  verplicht: boolean;
  /** Het type zoals de leerling het in Python schreef: int, str, float, bool. */
  soort: string;
  /** Een waarde om mee te beginnen, als tekst voor in het adres. */
  voorbeeld: string;
}

export interface Endpoint {
  methode: string;
  /** Het pad met de parameters tussen accolades: /items/{item_id}. */
  pad: string;
  /** De naam van de functie, zoals FastAPI hem toont (Lees Item). */
  titel: string;
  parameters: Parameter[];
  /**
   * Een voorbeeld voor de body, of null als het endpoint er geen leest of het
   * paneel hem niet kan sturen (een bestand).
   */
  body: string | null;
  /** Hoe het endpoint zijn body leest: JSON, de velden van een formulier, of een upload. */
  bodySoort: BodySoort | null;
  /**
   * De vakken in het pad die ook schuine strepen slikken (`{pad:path}`). Het
   * schema van de app zegt dat niet; de app geeft het er na de start bij.
   */
  ruim?: string[];
}

/** JSON (een Pydantic-model), een formulier (Form) of een upload (UploadFile). */
export type BodySoort = 'json' | 'formulier' | 'bestand';

/** Een verzoek zoals het naar de app gaat. */
export interface Verzoek {
  methode: string;
  /** Pad met eventueel een query: /items/3?q=rood. */
  pad: string;
  headers?: [string, string][];
  body?: string;
}

/** Het antwoord van de app. */
export interface Antwoord {
  status: number;
  headers: [string, string][];
  ms: number;
  bytes: number;
  /** De body als tekst, of anders als base64 (een plaatje). */
  tekst?: string;
  base64?: string;
  /** De fout, als de code van de leerling omviel. */
  fout?: Fout;
  /**
   * Het aantal seconden waarna de editor ophield met wachten: het endpoint
   * was nog niet klaar (een stream zonder eind). De body is wat er tot dan kwam.
   */
  afgebroken?: number;
  /** Databases die de app bij dit verzoek aanmaakte (de runner meldt ze). */
  databases?: string[];
}

/** Een fout in de code van de leerling tijdens een verzoek. */
export interface Fout {
  /** De fout zelf: ZeroDivisionError: division by zero. */
  tekst: string;
  /** Het bestand in het project, of null voor het startbestand. */
  bestand: string | null;
  regel: number | null;
  functie: string | null;
}

/** Wat de app na Uitvoeren over zichzelf zegt. */
export interface Api {
  /** De naam van de variabele met de app (meestal app). */
  naam: string;
  endpoints: Endpoint[];
  /**
   * De app draait, maar zijn schema lukte niet: de lijst met endpoints is
   * dan leeg zonder dat de app er geen heeft.
   */
  zonderSchema?: boolean;
  /**
   * De app heeft een limiet (slowapi, app.state.limiter). Het paneel stuurt
   * dan niets vanzelf: dat verzoek telde mee, en dan gaf een les die "5 van
   * de 20" belooft er 4.
   */
  beperkt?: boolean;
  /**
   * De app zette zijn handleiding uit (FastAPI(openapi_url=None)). Het paneel
   * toont de endpoints dan niet: de les zegt dat er niets meer te vinden is,
   * en thuis typt de leerling het adres zelf in de browser.
   */
  verborgen?: boolean;
}

type Schema = Record<string, unknown>;

const METHODES = ['get', 'post', 'put', 'patch', 'delete'];

const isObject = (w: unknown): w is Schema => typeof w === 'object' && w !== null;

/** Volgt een $ref naar components/schemas; een onbekende verwijzing is een leeg schema. */
function achter(schema: unknown, wortel: Schema): Schema {
  if (!isObject(schema)) return {};
  const ref = schema.$ref;
  if (typeof ref !== 'string') return schema;
  let doel: unknown = wortel;
  for (const deel of ref.replace(/^#\//, '').split('/')) {
    doel = isObject(doel) ? doel[deel] : undefined;
  }
  return isObject(doel) ? doel : {};
}

/**
 * Het schema zoals het geldt: achter een $ref, met wat er naast die $ref staat
 * eroverheen (een default: `kleur: Kleur = Kleur.blauw`), en de delen van een
 * allOf samengevoegd. `refs` krijgt elke verwijzing die gevolgd is, voor wie
 * een kring wil herkennen.
 */
function plat(schema: unknown, wortel: Schema, refs: string[] = []): Schema {
  if (!isObject(schema)) return {};
  let s = schema;
  if (typeof s.$ref === 'string') {
    if (refs.includes(s.$ref)) return {};
    refs.push(s.$ref);
    const { $ref: _, ...ernaast } = s;
    s = { ...plat(achter(s, wortel), wortel, refs), ...ernaast };
  }
  if (Array.isArray(s.allOf)) {
    const { allOf, ...rest } = s;
    s = Object.assign({}, ...allOf.map((deel) => plat(deel, wortel, refs)), rest) as Schema;
  }
  return s;
}

/** De keuzes van een `str | None`: anyOf of oneOf zonder null. */
function keuzes(schema: Schema): unknown[] {
  const lijst = (schema.anyOf ?? schema.oneOf) as unknown;
  if (!Array.isArray(lijst)) return [];
  return lijst.filter((k) => !(isObject(k) && k.type === 'null'));
}

/** Een voorbeeld voor tekst met een vaste vorm (date, datetime, EmailStr). */
const TEKSTVORMEN: Record<string, string> = {
  date: '2026-01-31',
  'date-time': '2026-01-31T12:00:00',
  time: '12:00:00',
  email: 'naam@example.com',
  uuid: '123e4567-e89b-12d3-a456-426614174000',
  uri: 'https://example.com/',
};

const PYTHON: Record<string, string> = {
  integer: 'int',
  number: 'float',
  string: 'str',
  boolean: 'bool',
  array: 'list',
  object: 'dict',
};

/** Het type van een parameter zoals het in de functie staat. */
export function soortVan(schema: unknown, wortel: Schema = {}): string {
  const s = plat(schema, wortel);
  const k = keuzes(s);
  if (k.length > 0) return k.map((keuze) => soortVan(keuze, wortel)).join(' | ');
  if (Array.isArray(s.enum)) return s.enum.map((w) => JSON.stringify(w)).join(' | ');
  if (typeof s.title === 'string' && s.type === 'object') return s.title;
  return typeof s.type === 'string' ? (PYTHON[s.type] ?? s.type) : 'waarde';
}

/**
 * Een waarde die bij het schema past, om een verzoek mee te beginnen. Een
 * model dat naar zichzelf wijst (een map met mappen), stopt bij de tweede
 * keer: `undefined`, en de lijst of het veld eromheen blijft leeg.
 */
export function voorbeeld(
  schema: unknown,
  wortel: Schema = {},
  bezig: ReadonlySet<string> = new Set(),
): unknown {
  const refs: string[] = [];
  const s = plat(schema, wortel, refs);
  if (refs.some((ref) => bezig.has(ref))) return undefined;
  const onderweg = refs.length > 0 ? new Set([...bezig, ...refs]) : bezig;
  if ('example' in s) return s.example;
  if (Array.isArray(s.examples) && s.examples.length > 0) return s.examples[0];
  if ('default' in s && s.default !== null) return s.default;
  if (Array.isArray(s.enum) && s.enum.length > 0) return s.enum[0];
  const k = keuzes(s);
  if (k.length > 0) return voorbeeld(k[0], wortel, onderweg);
  switch (s.type) {
    case 'integer':
    case 'number': {
      // Een grens uit Field(ge=12) of Field(gt=0): een voorbeeld dat de app
      // meteen weigert, leert niets.
      const basis = s.type === 'integer' ? 1 : 1.5;
      const stap = s.type === 'integer' ? 1 : 0.5;
      if (typeof s.minimum === 'number' && basis < s.minimum) return s.minimum;
      if (typeof s.exclusiveMinimum === 'number' && basis <= s.exclusiveMinimum) {
        return s.exclusiveMinimum + stap;
      }
      if (typeof s.maximum === 'number' && basis > s.maximum) return s.maximum;
      if (typeof s.exclusiveMaximum === 'number' && basis >= s.exclusiveMaximum) {
        return s.exclusiveMaximum - stap;
      }
      return basis;
    }
    case 'boolean':
      return true;
    case 'string': {
      const vorm = typeof s.format === 'string' ? TEKSTVORMEN[s.format] : undefined;
      if (vorm) return vorm;
      let woord = 'tekst';
      if (typeof s.minLength === 'number') woord = woord.padEnd(s.minLength, 'x');
      if (typeof s.maxLength === 'number') woord = woord.slice(0, s.maxLength);
      return woord;
    }
    case 'array': {
      // Een tuple[int, int]: elk vak heeft zijn eigen schema.
      if (Array.isArray(s.prefixItems)) {
        return s.prefixItems.map((vak) => voorbeeld(vak, wortel, onderweg) ?? null);
      }
      const item = voorbeeld(s.items, wortel, onderweg);
      return item === undefined ? [] : [item];
    }
    case 'object': {
      const uit: Record<string, unknown> = {};
      if (!isObject(s.properties)) return uit;
      for (const [naam, deel] of Object.entries(s.properties)) {
        const waarde = voorbeeld(deel, wortel, onderweg);
        if (waarde !== undefined) uit[naam] = waarde;
      }
      return uit;
    }
    default:
      return null;
  }
}

const alsTekst = (w: unknown): string =>
  w === null || w === undefined || typeof w === 'object' ? '' : String(w);

function parameterVan(ruw: unknown, wortel: Schema): Parameter | null {
  const p = achter(ruw, wortel);
  if (typeof p.name !== 'string') return null;
  const plek = p.in;
  if (plek !== 'path' && plek !== 'query' && plek !== 'header' && plek !== 'cookie') return null;
  const waarde = voorbeeld(p.schema, wortel);
  return {
    naam: p.name,
    plek,
    verplicht: p.required === true,
    soort: soortVan(p.schema, wortel),
    // Een lijst (ids: list[int]) is in het adres één waarde per keer: ?ids=1.
    voorbeeld: alsTekst(Array.isArray(waarde) ? waarde[0] : waarde),
  };
}

const FORMULIER = 'application/x-www-form-urlencoded';

/** De body van een endpoint: de soort, en een voorbeeld om mee te beginnen. */
function bodyVan(
  operatie: Schema,
  wortel: Schema,
): { body: string | null; bodySoort: BodySoort | null } {
  const body = achter(operatie.requestBody, wortel);
  const inhoud = isObject(body.content) ? body.content : {};
  const json = inhoud['application/json'];
  if (isObject(json)) {
    return {
      body: JSON.stringify(voorbeeld(json.schema, wortel) ?? null, null, 2),
      bodySoort: 'json',
    };
  }
  const formulier = inhoud[FORMULIER];
  if (isObject(formulier)) {
    // Eén veld per regel, zoals de leerling het intypt (zie metBody).
    const velden = voorbeeld(formulier.schema, wortel);
    const regels = isObject(velden)
      ? Object.entries(velden).map(([naam, w]) => `${naam}=${typeof w === 'object' ? '' : w}`)
      : [];
    return { body: regels.join('\n'), bodySoort: 'formulier' };
  }
  if (isObject(inhoud['multipart/form-data'])) return { body: null, bodySoort: 'bestand' };
  return { body: null, bodySoort: null };
}

/**
 * De endpoints van de app, in de volgorde waarin de leerling ze schreef. Een
 * schema dat geen object is (de app gaf er geen), geeft een lege lijst.
 */
export function endpointsUit(
  schema: unknown,
  ruim: Readonly<Record<string, readonly string[]>> = {},
): Endpoint[] {
  if (!isObject(schema) || !isObject(schema.paths)) return [];
  const uit: Endpoint[] = [];
  for (const [pad, item] of Object.entries(schema.paths)) {
    if (!isObject(item)) continue;
    for (const methode of METHODES) {
      const operatie = item[methode];
      if (!isObject(operatie)) continue;
      const ruw = [
        ...(Array.isArray(item.parameters) ? item.parameters : []),
        ...(Array.isArray(operatie.parameters) ? operatie.parameters : []),
      ];
      uit.push({
        methode: methode.toUpperCase(),
        pad,
        titel: typeof operatie.summary === 'string' ? operatie.summary : '',
        parameters: ruw
          .map((p) => parameterVan(p, schema))
          .filter((p): p is Parameter => p !== null),
        ...bodyVan(operatie, schema),
        ...(ruim[pad]?.length ? { ruim: [...ruim[pad]] } : {}),
      });
    }
  }
  return uit;
}

/**
 * Het adres waarmee een verzoek naar dit endpoint begint: elke parameter in
 * het pad ingevuld, en elke verplichte query-parameter erachter. Een
 * optionele query-parameter zet de leerling er zelf bij (metQuery).
 */
export function adresVoor(endpoint: Endpoint): string {
  let pad = endpoint.pad;
  for (const p of endpoint.parameters) {
    if (p.plek !== 'path') continue;
    pad = pad.replace(`{${p.naam}}`, encodeURIComponent(p.voorbeeld || p.naam));
  }
  for (const p of endpoint.parameters) {
    if (p.plek === 'query' && p.verplicht) pad = metQuery(pad, p.naam, p.voorbeeld);
  }
  return pad;
}

/** Het adres voor en na het eerste vraagteken. */
function bijVraagteken(adres: string): [string, string] {
  const plek = adres.indexOf('?');
  return plek < 0 ? [adres, ''] : [adres.slice(0, plek), adres.slice(plek + 1)];
}

/** Zet een query-parameter achter het adres; staat hij er al, dan verandert er niets. */
export function metQuery(adres: string, naam: string, waarde: string): string {
  // Alleen het eerste vraagteken scheidt: een waarde mag er zelf een hebben.
  const [pad, query] = bijVraagteken(adres);
  const delen = query ? query.split('&') : [];
  const sleutel = encodeURIComponent(naam);
  if (delen.some((d) => d.split('=')[0] === sleutel)) return adres;
  delen.push(`${sleutel}=${encodeURIComponent(waarde)}`);
  return `${pad}?${delen.join('&')}`;
}

// De eigen app, zoals een les of de terminal van uvicorn hem noemt.
const EIGEN_SERVER = /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(?=[/?#]|$)/i;

/**
 * Wat de leerling in de adresbalk typte, als pad voor de app. Een adres met
 * de server ervoor (http://localhost:8000/items, zoals in de les) is hetzelfde
 * als /items; een adres zonder schuine streep krijgt er een.
 */
export function padVan(adres: string): string {
  // Met of zonder http:// ervoor: de adresbalk van een browser laat het weg.
  // Wat na een # staat, stuurt een browser niet naar de server.
  const kaal = adres.trim().replace(EIGEN_SERVER, '').replace(/#.*$/, '');
  if (kaal === '') return '/';
  return kaal.startsWith('/') ? kaal : `/${kaal}`;
}

/** Of het adres deze query-parameter al heeft. */
export function heeftQuery(adres: string, naam: string): boolean {
  return new URLSearchParams(bijVraagteken(adres)[1].replace(/#.*$/, '')).has(naam);
}

/**
 * Een adres dat een bestand is (een naam met een extensie, zoals
 * /static/formulier.html) en geen endpoint: Verstuur maakt er een GET van,
 * zoals een adresbalk. Alleen als het paneel de endpoints kent: zonder schema
 * of met de handleiding uit is de lijst leeg, en een POST naar /inloggen werd
 * dan stil een GET.
 */
export function isBestandZonderEndpoint(api: Api, methode: string, adres: string): boolean {
  if (methode === 'GET' || api.zonderSchema || api.verborgen) return false;
  const laatste = padVan(adres).split('?')[0].split('/').pop() ?? '';
  if (!/\.[a-z0-9]+$/i.test(laatste)) return false;
  return !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].some((m) =>
    endpointBij(api.endpoints, m, adres),
  );
}

/**
 * De methode waarmee Verstuur gaat. Na Uitvoeren staat het eerste endpoint
 * klaar, vaak een POST. Een adres dat bij het klaargezette endpoint hoort
 * (een sleutel ingevuld, een query erbij), houdt zijn methode. Een ander adres
 * is een GET, zoals in een adresbalk, tenzij de leerling de methode zelf in de
 * lijst koos: in Wie mag wat gaf "open /berichten" na POST /registreer een
 * melding over JSON, en "open /bericht in je browser" een 422 waar de les 405
 * belooft.
 */
export function methodeBijVerstuur(
  api: Api,
  methode: string,
  adres: string,
  keuze: { klaar: { methode: string; pad: string } | null; methodeGekozen: boolean },
): string {
  if (methode !== 'GET' && !keuze.methodeGekozen) {
    const nu = endpointBij(api.endpoints, methode, adres);
    const { klaar } = keuze;
    const toen =
      klaar && klaar.methode === methode
        ? endpointBij(api.endpoints, klaar.methode, klaar.pad)
        : null;
    if (!nu || nu !== toen) return 'GET';
  }
  return isBestandZonderEndpoint(api, methode, adres) ? 'GET' : methode;
}

/** Het endpoint waar een verzoek bij hoort, of null: voor de markering in de lijst. */
export function endpointBij(
  endpoints: readonly Endpoint[],
  methode: string,
  adres: string,
): Endpoint | null {
  const pad = padVan(adres).split('?')[0];
  const veilig = (deel: string) => deel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const past = (e: Endpoint) => {
    if (e.methode !== methode) return false;
    // Een vak als {pad:path} slikt ook schuine strepen (e.ruim), elk ander
    // vak is één stuk van het pad.
    const vorm = e.pad
      .split(/(\{[^}]+\})/)
      .map((deel) => {
        const vak = /^\{([^}]+)\}$/.exec(deel);
        if (!vak) return veilig(deel);
        return e.ruim?.includes(vak[1]) ? '.+' : '[^/]+';
      })
      .join('');
    return new RegExp(`^${vorm}$`).test(pad);
  };
  // De app kiest het eerste endpoint dat past, in de volgorde van de code:
  // staat /boeken/{nummer} boven /boeken/nieuw, dan krijgt dat het verzoek.
  return endpoints.find(past) ?? null;
}

// De namen zoals Python 3.13 ze geeft (http.HTTPStatus), en dus zoals
// `fastapi dev` ze in de terminal zet.
const STATUS: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  303: 'See Other',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  418: "I'm a Teapot",
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  503: 'Service Unavailable',
};

/** De statuscode met zijn naam: 404 Not Found. */
export function statusNaam(status: number): string {
  const naam = STATUS[status];
  return naam ? `${status} ${naam}` : String(status);
}

export type StatusSoort = 'goed' | 'verder' | 'verzoek' | 'server';

/** De groep van een statuscode: voor de kleur, naast de code en de naam. */
export function statusSoort(status: number): StatusSoort {
  if (status >= 500) return 'server';
  if (status >= 400) return 'verzoek';
  if (status >= 300) return 'verder';
  return 'goed';
}

/** Eén zin bij een statuscode die een beginner vaak ziet, of null. */
export function statusUitleg(antwoord: Antwoord): string | null {
  // De 404 en 405 van FastAPI zelf zeggen dat er geen endpoint is. Een 404
  // uit de code van de leerling (raise HTTPException(status_code=404)) zegt
  // iets anders: het endpoint bestaat en doet wat de les wil laten zien.
  const vanFastApi = (detail: string) =>
    (antwoord.tekst ?? '').replace(/\s/g, '') === `{"detail":"${detail}"}`.replace(/\s/g, '');
  switch (antwoord.status) {
    case 404:
      return vanFastApi('Not Found')
        ? 'Op dit adres staat geen endpoint. Controleer het pad en de methode.'
        : null;
    case 405:
      return vanFastApi('Method Not Allowed')
        ? 'Dit pad bestaat, maar niet met deze methode.'
        : null;
    case 422:
      return 'De app kreeg het verzoek, maar een waarde klopt niet. In detail staat welke.';
    case 500:
      // Een 500 die de leerling zelf teruggeeft (HTTPException), is geen
      // fout in zijn code: in de uitvoer staat dan niets.
      return antwoord.fout ? 'Je code gaf een fout. De melding staat in de uitvoer.' : null;
    case 504:
      return antwoord.afgebroken
        ? 'Je endpoint gaf geen antwoord. De editor wacht niet langer.'
        : null;
    default:
      return null;
  }
}

/**
 * Of dit het adres van een andere site is (www.google.nl, https://...): het
 * paneel bereikt alleen de eigen app.
 */
export function isAndereSite(adres: string): boolean {
  const kaal = adres.trim();
  if (EIGEN_SERVER.test(kaal)) return false;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(kaal) || /^www\./i.test(kaal);
}

/**
 * Wat er mis is met een body die geen JSON is, voor de drie fouten die een
 * leerling uit Python meeneemt. De melding van de browser is Engels en telt
 * in tekens.
 */
export function jsonHint(body: string): string {
  // Wat tussen dubbele aanhalingstekens staat, telt niet mee: "True Grit" is
  // geen True. Een tekst loopt niet over een regeleinde heen.
  const zonderTekst = body.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  if (zonderTekst.replace(/""/g, '').includes('"')) {
    return 'Er mist een dubbel aanhalingsteken: een tekst begint en eindigt met ".';
  }
  if (zonderTekst.includes("'")) {
    return 'JSON gebruikt dubbele aanhalingstekens: "titel", niet \'titel\'.';
  }
  if (/\b(True|False|None)\b/.test(zonderTekst)) {
    return 'In JSON is het true, false en null, met kleine letters. True, False en None zijn Python.';
  }
  if (/[{,]\s*[A-Za-z_]\w*\s*:/.test(zonderTekst)) {
    return 'In JSON staat ook de naam van een veld tussen dubbele aanhalingstekens: "titel": ...';
  }
  if (/,\s*[}\]]/.test(zonderTekst)) return 'In JSON mag er geen komma staan na het laatste veld.';
  return "Controleer de aanhalingstekens, de komma's en de haakjes.";
}

export function kop(antwoord: Antwoord, naam: string): string | null {
  const gevonden = antwoord.headers.find(([k]) => k.toLowerCase() === naam);
  return gevonden ? gevonden[1] : null;
}

export type AntwoordSoort = 'json' | 'html' | 'beeld' | 'tekst' | 'leeg' | 'anders';

/** Hoe het paneel de body toont. */
export function antwoordSoort(antwoord: Antwoord): AntwoordSoort {
  if (antwoord.bytes === 0) return 'leeg';
  const soort = (kop(antwoord, 'content-type') ?? '').toLowerCase();
  if (soort.includes('json')) return 'json';
  if (soort.startsWith('text/html')) return 'html';
  if (soort.startsWith('image/')) return 'beeld';
  return antwoord.tekst === undefined ? 'anders' : 'tekst';
}

/**
 * JSON met inspringing; wat geen JSON is, blijft zoals het is. De tekst wordt
 * opnieuw ingesprongen, niet gelezen en opnieuw geschreven: JavaScript zet
 * sleutels die een getal zijn op volgorde ("2" vóór "10"), maakt van 1.0 een
 * 1 en rondt een groot getal af. De leerling ziet wat zijn app stuurde.
 */
export function mooieJson(tekst: string): string {
  try {
    JSON.parse(tekst);
  } catch {
    return tekst;
  }
  let uit = '';
  let diep = 0;
  let inTekst = false;
  const regel = () => `\n${'  '.repeat(diep)}`;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (inTekst) {
      uit += c;
      if (c === '\\') uit += tekst[++i] ?? '';
      else if (c === '"') inTekst = false;
      continue;
    }
    if (c === '"') {
      inTekst = true;
      uit += c;
    } else if (c === '{' || c === '[') {
      const sluit = c === '{' ? '}' : ']';
      const leeg = /^\s*$/.test(tekst.slice(i + 1, tekst.indexOf(sluit, i + 1)));
      if (leeg) {
        uit += c + sluit;
        i = tekst.indexOf(sluit, i + 1);
      } else {
        diep++;
        uit += c + regel();
      }
    } else if (c === '}' || c === ']') {
      diep--;
      uit += regel() + c;
    } else if (c === ',') {
      uit += c + regel();
    } else if (c === ':') {
      uit += ': ';
    } else if (!/\s/.test(c)) {
      uit += c;
    }
  }
  return uit;
}

/**
 * Waar een redirect heen wijst, als pad voor de app. Null als het antwoord
 * geen redirect is, of naar een andere site wijst.
 */
export function volgAdres(antwoord: Antwoord, pad = '/'): string | null {
  if (antwoord.status < 300 || antwoord.status >= 400) return null;
  const doel = kop(antwoord, 'location');
  if (!doel) return null;
  // Een relatief adres (../lijst, ?pagina=2) hangt af van waar je was.
  let naar: URL;
  try {
    naar = new URL(doel, `http://localhost:8000${pad.startsWith('/') ? pad : `/${pad}`}`);
  } catch {
    return null;
  }
  if (!/^(localhost|127\.0\.0\.1)$/.test(naar.hostname)) return null;
  return naar.pathname + naar.search;
}

/** De regel in de uitvoer bij een verzoek, zoals de terminal van `fastapi dev` hem toont. */
export function logRegel(verzoek: Verzoek, status: number): string {
  return `${verzoek.methode} ${verzoek.pad} → ${statusNaam(status)}\n`;
}

/**
 * De body en de headers voor een verzoek. Een methode zonder body (GET)
 * stuurt er geen. JSON gaat mee zoals het er staat, en geeft een melding als
 * het geen JSON is: dat ziet de leerling liever hier dan als 422. Een
 * formulier is één veld per regel (`naam=Sam`), zoals de velden in de HTML
 * onder elkaar staan; de waarden gaan gecodeerd mee, zoals een browser ze
 * stuurt.
 */
export function metBody(
  methode: string,
  pad: string,
  body: string,
  soort: BodySoort = 'json',
): { verzoek: Verzoek } | { fout: string } {
  const kaal = body.trim();
  if (methode === 'GET' || kaal === '') return { verzoek: { methode, pad } };
  if (soort === 'formulier') {
    const velden = new URLSearchParams();
    for (const regel of kaal.split('\n')) {
      if (regel.trim() === '') continue;
      const is = regel.indexOf('=');
      if (is < 1)
        return { fout: `Elke regel is één veld, als naam=waarde. Dit is er geen: ${regel}` };
      // "naam = Sam" is het veld naam met de waarde Sam, zonder de spaties
      // die de leerling om het is-teken zette.
      velden.append(regel.slice(0, is).trim(), regel.slice(is + 1).trim());
    }
    return {
      verzoek: { methode, pad, headers: [['content-type', FORMULIER]], body: velden.toString() },
    };
  }
  try {
    JSON.parse(kaal);
  } catch {
    return { fout: `De body is geen geldige JSON. ${jsonHint(kaal)}` };
  }
  return {
    verzoek: { methode, pad, headers: [['content-type', 'application/json']], body: kaal },
  };
}

/** De fout van een verzoek voor in de uitvoer, met de regel in de code van de leerling. */
export function foutTekst(fout: Fout, startbestand: string): string {
  if (fout.regel === null) return `${fout.tekst}\n`;
  const waar = `Fout op regel ${fout.regel} van ${fout.bestand ?? startbestand}`;
  const functie = fout.functie && fout.functie !== '<module>' ? ` (in ${fout.functie})` : '';
  return `${waar}${functie}\n${fout.tekst}\n`;
}

/**
 * Een zin bij een fout die in de browser iets anders betekent dan op de eigen
 * computer, of null. De melding van Python zegt "pip install …", en dat kan
 * hier niet.
 */
export function browserHint(fout: string): string | null {
  if (fout.includes("can't start new thread")) {
    return 'Dit onderdeel heeft threads nodig, en die zijn er niet in de browser. Een TestClient werkt hier daarom niet: stuur je verzoek in het paneel API.';
  }
  const pakket = /ModuleNotFoundError: No module named '([^']+)'/.exec(fout);
  if (pakket) {
    return `De online editor kent geen pakket ${pakket[1]}, en installeren kan hier niet. Is het een eigen bestand, controleer dan de naam.`;
  }
  return null;
}
