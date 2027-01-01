import type { Schrijfplan } from '../../oude-opslag';

// Het werk van het oude adres in de opslag van deze site zetten. Wat hier al
// staat, blijft: een leerling die op het nieuwe adres verder werkte, raakt
// niets kwijt. Los van het onderdeel (Overzetten.tsx), zodat een test elke
// afloop van de database kan naspelen.

export type Telling = { nieuw: number; bestond: number };

/** Zo lang mag het openen van een database duren. */
export const GEDULD_MS = 5000;

function open(naam: string, store: string, versie?: number): Promise<IDBDatabase> {
  return new Promise((klaar, mis) => {
    const verzoek = indexedDB.open(naam, versie);
    verzoek.onupgradeneeded = () => {
      const db = verzoek.result;
      if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
    };
    // Een verzoek is niet in te trekken. Gaat de database na het opgeven alsnog
    // open, dan moet hij dicht: een verbinding zonder eigenaar houdt op zijn
    // beurt elke volgende tegen.
    let opgegeven = false;
    const geefOp = () => {
      clearTimeout(klok);
      opgegeven = true;
      mis(new Error('geblokkeerd door een ander tabblad'));
    };
    // Een ander tabblad houdt de oude versie vast. Zonder dit bleef de pagina
    // voor altijd op "Werk overzetten…" staan.
    verzoek.onblocked = geefOp;
    // Een tweede poging staat in de rij achter de eerste, en krijgt zolang geen
    // enkel bericht van de browser, ook geen `blocked`.
    const klok = setTimeout(geefOp, GEDULD_MS);
    verzoek.onerror = () => {
      clearTimeout(klok);
      mis(verzoek.error);
    };
    verzoek.onsuccess = () => {
      clearTimeout(klok);
      if (opgegeven) verzoek.result.close();
      else klaar(verzoek.result);
    };
  });
}

/** Open een database en zorg dat de store bestaat, zonder bestaande stores te raken. */
async function openMetStore(naam: string, store: string): Promise<IDBDatabase> {
  const db = await open(naam, store);
  if (db.objectStoreNames.contains(store)) return db;
  const versie = db.version + 1;
  db.close();
  return open(naam, store, versie);
}

/** Voegt items toe die er nog niet zijn. */
async function voegToe(
  database: string,
  store: string,
  items: [IDBValidKey, unknown][],
): Promise<Telling> {
  const db = await openMetStore(database, store);
  try {
    return await new Promise((klaar, mis) => {
      const telling = { nieuw: 0, bestond: 0 };
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const [sleutel, waarde] of items) {
        const verzoek = os.add(waarde, sleutel);
        verzoek.onsuccess = () => {
          telling.nieuw += 1;
        };
        verzoek.onerror = (event) => {
          // Bestaat al: dat van het nieuwe adres wint. De transactie loopt door.
          if (verzoek.error?.name === 'ConstraintError') {
            event.preventDefault();
            telling.bestond += 1;
          }
        };
      }
      tx.oncomplete = () => klaar(telling);
      // Niet onerror: is de opslag vol, dan breekt de browser de transactie af
      // met alleen een abort.
      tx.onabort = () => mis(tx.error ?? new Error('afgebroken'));
    });
  } finally {
    db.close();
  }
}

export async function bewaar(plan: Schrijfplan): Promise<Telling> {
  const samen: Telling = { nieuw: 0, bestond: 0 };
  for (const [sleutel, waarde] of plan.localStorage) {
    if (window.localStorage.getItem(sleutel) === null) {
      window.localStorage.setItem(sleutel, waarde);
      samen.nieuw += 1;
    } else {
      samen.bestond += 1;
    }
  }
  for (const { database, store, items } of plan.indexedDB) {
    const { nieuw, bestond } = await voegToe(database, store, items);
    samen.nieuw += nieuw;
    samen.bestond += bestond;
  }
  return samen;
}
