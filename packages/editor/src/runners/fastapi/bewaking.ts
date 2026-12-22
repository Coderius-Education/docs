import { wachttijdInvoer } from '@coderius/python-runner/PyodideProvider';
import { MODULE, vanDeEditor } from './server';

// Een lus die nooit stopt (`while True:` zonder break) hield de hoofdthread
// vast: het tabblad van de browser bevroor, en de leerling kon alleen nog
// sluiten. Op de eigen computer drukt hij op Ctrl+C.
//
// Python in Pyodide kijkt af en toe of er zo'n Ctrl+C klaarstaat, in de buffer
// van setInterruptBuffer. Meestal is dat gedeeld geheugen waar een andere
// thread in schrijft; hier is het een object dat zelf op de klok kijkt. Loopt
// Python langer dan de grens achter elkaar door, dan zegt het "Ctrl+C", en
// server.ts maakt er een gewone fout van op de regel waar de code was
// (`Afgebroken`). Gemeten: een lus van zes miljoen rondes wordt er 5% trager van.
//
// Achter elkaar: zodra Python wacht (een await, een verzoek van een script),
// is de browser weer aan de beurt, en begint de tijd opnieuw. Het einde van
// zo'n beurt is een microtaak: die draait pas als Python klaar is of wacht.
//
// Wat het niet onderbreekt: één lange aanroep in C, zoals time.sleep(60).

/** Zo lang mag main.py of een endpoint achter elkaar rekenen, in ms. */
export const GRENS_APP = 10_000;
/** Een script naast de app: meten.py uit Wachtwoorden rekent op een trage laptop twintig seconden. */
export const GRENS_SCRIPT = 60_000;
/**
 * Vangt de code de onderbreking zelf op (except: pass), dan komt er hierna nog
 * een, en die laat zich niet opvangen (_onderbreek in server.ts).
 */
const OPNIEUW_NA = 500;

interface MetOnderbreking {
  setInterruptBuffer(buffer: unknown): void;
  runPython(code: string, opties?: { filename?: string }): unknown;
}

export interface Bewaking {
  aan(grens: number): void;
  uit(): void;
}

export function maakBewaking(pyodide: MetOnderbreking): Bewaking {
  let grens = 0;
  let einde = 0;
  let gewacht = 0;
  let inBeurt = false;
  const begin = (nu: number) => {
    einde = nu + grens;
    gewacht = wachttijdInvoer();
  };
  let onderbroken = false;
  const eindeBeurt = () => {
    inBeurt = false;
    if (!onderbroken) return;
    onderbroken = false;
    pyodide.runPython(`__import__(${JSON.stringify(MODULE)}).soepel()`, vanDeEditor());
  };
  const buffer = {
    get 0() {
      const nu = performance.now();
      if (!inBeurt) {
        inBeurt = true;
        begin(nu);
        queueMicrotask(eindeBeurt);
      }
      // Wachten op input() met prompt() telt niet mee.
      if (nu < einde + wachttijdInvoer() - gewacht) return 0;
      einde = nu + OPNIEUW_NA;
      gewacht = wachttijdInvoer();
      onderbroken = true;
      return 2;
    },
    // Pyodide zet hem na het lezen terug op 0.
    set 0(_waarde: number) {},
  };
  return {
    aan(nieuw) {
      grens = nieuw;
      // Ook als er al een beurt loopt, met de grens van daarvoor.
      begin(performance.now());
      pyodide.runPython(
        `__import__(${JSON.stringify(MODULE)}).grens(${nieuw / 1000})`,
        vanDeEditor(),
      );
      pyodide.setInterruptBuffer(buffer);
    },
    uit() {
      pyodide.setInterruptBuffer(undefined);
    },
  };
}
