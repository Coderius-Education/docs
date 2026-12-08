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

/** De keuzes van een `str | None`: anyOf of oneOf zonder null. */
function keuzes(schema: Schema): unknown[] {
  const lijst = (schema.anyOf ?? schema.oneOf) as unknown;
  if (!Array.isArray(lijst)) return [];
  return lijst.filter((k) => !(isObject(k) && k.type === 'null'));
}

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
  const s = achter(schema, wortel);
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
  let onderweg = bezig;
  if (isObject(schema) && typeof schema.$ref === 'string') {
    if (bezig.has(schema.$ref)) return undefined;
    onderweg = new Set([...bezig, schema.$ref]);
  }
  const s = achter(schema, wortel);
  if ('example' in s) return s.example;
  if (Array.isArray(s.examples) && s.examples.length > 0) return s.examples[0];
  if ('default' in s && s.default !== null) return s.default;
  if (Array.isArray(s.enum) && s.enum.length > 0) return s.enum[0];
  const k = keuzes(s);
  if (k.length > 0) return voorbeeld(k[0], wortel, onderweg);
  switch (s.type) {
    case 'integer':
      return 1;
    case 'number':
      return 1.5;
    case 'boolean':
      return true;
    case 'string':
      return 'tekst';
    case 'array': {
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
    voorbeeld:
      waarde === null || waarde === undefined || typeof waarde === 'object' ? '' : String(waarde),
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
export function endpointsUit(schema: unknown): Endpoint[] {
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

/** Zet een query-parameter achter het adres; staat hij er al, dan verandert er niets. */
export function metQuery(adres: string, naam: string, waarde: string): string {
  const [pad, query = ''] = adres.split('?', 2);
  const delen = query ? query.split('&') : [];
  const sleutel = encodeURIComponent(naam);
  if (delen.some((d) => d.split('=')[0] === sleutel)) return adres;
  delen.push(`${sleutel}=${encodeURIComponent(waarde)}`);
  return `${pad}?${delen.join('&')}`;
}

/**
 * Wat de leerling in de adresbalk typte, als pad voor de app. Een adres met
 * de server ervoor (http://localhost:8000/items, zoals in de les) is hetzelfde
 * als /items; een adres zonder schuine streep krijgt er een.
 */
export function padVan(adres: string): string {
  const kaal = adres.trim().replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '');
  if (kaal === '') return '/';
  return kaal.startsWith('/') ? kaal : `/${kaal}`;
}

/** Het endpoint waar een verzoek bij hoort, of null: voor de markering in de lijst. */
export function endpointBij(
  endpoints: readonly Endpoint[],
  methode: string,
  adres: string,
): Endpoint | null {
  const pad = padVan(adres).split('?')[0];
  const past = (e: Endpoint) => {
    if (e.methode !== methode) return false;
    const vorm = e.pad
      .split(/\{[^}]+\}/)
      .map((deel) => deel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('[^/]+');
    return new RegExp(`^${vorm}$`).test(pad);
  };
  // Een vast pad (/items/nieuw) gaat voor een pad met een parameter.
  return (
    endpoints.find((e) => e.pad === pad && e.methode === methode) ?? endpoints.find(past) ?? null
  );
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
export function statusUitleg(status: number): string | null {
  switch (status) {
    case 404:
      return 'Op dit adres staat geen endpoint. Controleer het pad en de methode.';
    case 405:
      return 'Dit pad bestaat, maar niet met deze methode.';
    case 422:
      return 'De app kreeg het verzoek, maar een waarde klopt niet. In detail staat welke.';
    case 500:
      return 'Je code gaf een fout. De melding staat in de uitvoer.';
    default:
      return null;
  }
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

/** JSON met inspringing; wat geen JSON is, blijft zoals het is. */
export function mooieJson(tekst: string): string {
  try {
    return JSON.stringify(JSON.parse(tekst), null, 2);
  } catch {
    return tekst;
  }
}

/**
 * Waar een redirect heen wijst, als pad voor de app. Null als het antwoord
 * geen redirect is, of naar een andere site wijst.
 */
export function volgAdres(antwoord: Antwoord): string | null {
  if (antwoord.status < 300 || antwoord.status >= 400) return null;
  const doel = kop(antwoord, 'location');
  if (!doel) return null;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(doel)) return padVan(doel);
  return /^[a-z][a-z0-9+.-]*:/i.test(doel) || doel.startsWith('//') ? null : padVan(doel);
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
      velden.append(regel.slice(0, is).trim(), regel.slice(is + 1));
    }
    return {
      verzoek: { methode, pad, headers: [['content-type', FORMULIER]], body: velden.toString() },
    };
  }
  try {
    JSON.parse(kaal);
  } catch (err) {
    const reden = err instanceof Error ? err.message : String(err);
    return { fout: `De body is geen geldige JSON: ${reden}` };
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
