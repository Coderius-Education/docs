import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GEDULD_MS, bewaar } from './bewaar';

// Werk van het oude adres in de opslag van de cursus zetten. De browser doet
// dit in Chromium; hier staat een nagemaakte IndexedDB, zodat ook de aflopen
// te spelen zijn die een echte zelden geeft: een ander tabblad dat de oude
// versie vasthoudt, en een volle schijf.

type Db = { versie: number; stores: Map<string, Map<IDBValidKey, unknown>> };
let databases: Map<string, Db>;
let geblokkeerd: boolean;
/** Verzoeken die achter een geblokkeerd verzoek staan, zoals in de browser. */
let rij: (() => void)[];
let vol: boolean;
let open: number;

const straks = (f: () => void) => setTimeout(f, 0);

function maakTransactie(db: Db, naam: string) {
  const inhoud = db.stores.get(naam) as Map<IDBValidKey, unknown>;
  const nieuw = new Map<IDBValidKey, unknown>();
  // biome-ignore lint/suspicious/noExplicitAny: een nagemaakte IDBTransaction.
  const tx: any = { error: null };
  let bezig = 0;
  let klaar = false;
  const af = () => {
    if (bezig > 0 || klaar) return;
    klaar = true;
    if (vol) {
      // Een volle opslag: alleen een abort, geen enkel verzoek geeft een fout.
      tx.error = new Error('QuotaExceededError');
      tx.onabort?.();
      return;
    }
    for (const [k, v] of nieuw) inhoud.set(k, v);
    tx.oncomplete?.();
  };
  tx.objectStore = () => ({
    add(waarde: unknown, sleutel: IDBValidKey) {
      // biome-ignore lint/suspicious/noExplicitAny: een nagemaakte IDBRequest.
      const verzoek: any = { error: null };
      bezig += 1;
      straks(() => {
        bezig -= 1;
        if (klaar) return;
        if (inhoud.has(sleutel)) {
          verzoek.error = { name: 'ConstraintError' };
          const tegen: number[] = [];
          verzoek.onerror?.({ preventDefault: () => void tegen.push(1) });
          if (tegen.length === 0) {
            klaar = true;
            tx.onabort?.();
          }
        } else {
          nieuw.set(sleutel, waarde);
          verzoek.onsuccess?.();
        }
        straks(af);
      });
      return verzoek;
    },
  });
  straks(af);
  return tx;
}

const nepIndexedDB = {
  open(naam: string, versie?: number) {
    // biome-ignore lint/suspicious/noExplicitAny: een nagemaakte IDBOpenDBRequest.
    const verzoek: any = {};
    const voerUit = () => {
      const bestaand = databases.get(naam);
      const db = bestaand ?? { versie: 0, stores: new Map() };
      const wil = versie ?? (db.versie || 1);
      if (bestaand && wil > db.versie && geblokkeerd) {
        rij.push(voerUit);
        verzoek.onblocked?.();
        return;
      }
      databases.set(naam, db);
      verzoek.result = {
        version: wil,
        objectStoreNames: { contains: (s: string) => db.stores.has(s) },
        createObjectStore: (s: string) => db.stores.set(s, new Map()),
        transaction: (s: string) => maakTransactie(db, s),
        close: () => {
          open -= 1;
        },
      };
      open += 1;
      if (wil > db.versie) {
        db.versie = wil;
        verzoek.onupgradeneeded?.();
      }
      verzoek.onsuccess?.();
    };
    // Achter een verzoek dat wacht, wacht dit ook: zonder enig bericht.
    straks(() => (rij.length > 0 ? void rij.push(voerUit) : voerUit()));
    return verzoek;
  },
};
/** Het andere tabblad gaat dicht. */
function andereTabbladDicht() {
  geblokkeerd = false;
  for (const voerUit of rij.splice(0)) voerUit();
}

const plan = (items: [IDBValidKey, unknown][], localStorage: [string, string][] = []) => ({
  localStorage,
  indexedDB: [{ database: 'coderius:web:oefenvelden', store: 'velden', items }],
});
const inhoud = () =>
  Object.fromEntries(databases.get('coderius:web:oefenvelden')?.stores.get('velden') ?? []);

beforeEach(() => {
  databases = new Map();
  geblokkeerd = false;
  rij = [];
  vol = false;
  open = 0;
  const opslag = new Map<string, string>();
  vi.stubGlobal('indexedDB', nepIndexedDB);
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => opslag.get(k) ?? null,
      setItem: (k: string, v: string) => void opslag.set(k, v),
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  // Een verbinding die open blijft, houdt een volgend tabblad tegen.
  expect(open).toBe(0);
  vi.unstubAllGlobals();
});

describe('bewaar', () => {
  it('zet alles neer in een lege browser', async () => {
    const telling = await bewaar(plan([['/web/a', 1]], [['coderius:web:code', 'x']]));
    expect(telling).toEqual({ nieuw: 2, bestond: 0 });
    expect(inhoud()).toEqual({ '/web/a': 1 });
    expect(window.localStorage.getItem('coderius:web:code')).toBe('x');
  });

  it('laat staan wat er al was: wie hier verder werkte, raakt niets kwijt', async () => {
    await bewaar(plan([['/web/a', 'nieuw werk']], [['k', 'nieuw werk']]));
    const telling = await bewaar(
      plan(
        [
          ['/web/a', 'oud werk'],
          ['/web/b', 'oud werk'],
        ],
        [['k', 'oud werk']],
      ),
    );
    expect(telling).toEqual({ nieuw: 1, bestond: 2 });
    expect(inhoud()).toEqual({ '/web/a': 'nieuw werk', '/web/b': 'oud werk' });
    expect(window.localStorage.getItem('k')).toBe('nieuw werk');
  });

  it('voegt de store toe aan een database die hem nog niet heeft', async () => {
    databases.set('coderius:web:oefenvelden', {
      versie: 3,
      stores: new Map([['ander', new Map()]]),
    });
    expect(await bewaar(plan([['/web/a', 1]]))).toEqual({ nieuw: 1, bestond: 0 });
    const db = databases.get('coderius:web:oefenvelden');
    expect(db?.versie).toBe(4);
    expect([...(db?.stores.keys() ?? [])]).toEqual(['ander', 'velden']);
  });

  it('houdt een ander tabblad de database vast, dan is dat een fout en geen eindeloos wachten', async () => {
    databases.set('coderius:web:oefenvelden', { versie: 1, stores: new Map() });
    geblokkeerd = true;
    await expect(bewaar(plan([['/web/a', 1]]))).rejects.toThrow('ander tabblad');
  });

  it('ook een tweede poging wacht niet eindeloos, en na het sluiten lukt het', async () => {
    // In Chromium nagespeeld: de tweede poging staat achter de eerste en krijgt
    // geen enkel event; eerst bleef de pagina daar hangen. En de opgegeven
    // verbindingen gingen later alsnog open (de telling in afterEach).
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    databases.set('coderius:web:oefenvelden', { versie: 1, stores: new Map() });
    geblokkeerd = true;
    const poging = async () => {
      const uit = bewaar(plan([['/web/a', 1]])).then(
        (t) => t,
        (e: Error) => e.message,
      );
      await vi.advanceTimersByTimeAsync(GEDULD_MS + 10);
      return uit;
    };
    expect(await poging()).toContain('ander tabblad');
    expect(await poging()).toContain('ander tabblad');
    andereTabbladDicht();
    expect(await poging()).toEqual({ nieuw: 1, bestond: 0 });
  });

  it('is de opslag vol, dan is dat een fout en geen "overgezet"', async () => {
    vol = true;
    await expect(bewaar(plan([['/web/a', 1]]))).rejects.toThrow('QuotaExceededError');
  });
});
