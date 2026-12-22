// Pakketten van Pyodide laden, met alles waar ze van afhangen.
//
// loadPackage gooit niet als een wheel niet aankomt (een haperend netwerk, een
// school die één bestand tegenhoudt): het meldt dat alleen. En het onthoudt de
// rest als geladen. Miste alleen pydantic_core, dan was fastapi "geladen", en
// vroeg loadPackage('fastapi') bij een volgende poging niets meer op: elke
// poging eindigde in "No module named 'pydantic_core'", tot de leerling de
// pagina herlaadde. Hier vraagt elke poging bij zijn eigen naam wat er mist.

interface Pakket {
  name: string;
  depends?: string[];
}

export interface PyodideMetWheels {
  loadPackage(
    namen: string[],
    opties: { messageCallback: (m: string) => void; errorCallback: (m: string) => void },
  ): Promise<unknown>;
  /** Wat er geladen is, onder de naam uit het pakket (`Jinja2`, `pydantic_core`). */
  loadedPackages?: Record<string, unknown>;
  lockfile?: { packages: Record<string, Pakket> };
}

/** Zo vaak vraagt één aanroep een bestand dat niet aankwam. */
const POGINGEN = 2;

/** De naam zoals hij in de lock staat: de afhankelijkheden schrijven soms pydantic_core. */
const inLock = (naam: string) => naam.toLowerCase().replace(/[-_.]+/g, '-');

/** Deze pakketten en alles waar ze van afhangen, onder de naam uit de lock. */
export function metAfhankelijkheden(
  packages: Record<string, Pakket>,
  namen: readonly string[],
): string[] {
  const uit = new Set<string>();
  const rij = namen.map(inLock);
  for (let naam = rij.pop(); naam !== undefined; naam = rij.pop()) {
    if (uit.has(naam)) continue;
    uit.add(naam);
    rij.push(...(packages[naam]?.depends ?? []).map(inLock));
  }
  return [...uit];
}

/** Laadt de pakketten, en geeft de namen terug van wat er daarna nog mist. */
export async function laadWheels(
  pyodide: PyodideMetWheels,
  namen: readonly string[],
): Promise<string[]> {
  const packages = pyodide.lockfile?.packages ?? {};
  const alles = metAfhankelijkheden(packages, namen);
  const mist = () =>
    alles.filter((naam) => !pyodide.loadedPackages?.[packages[naam]?.name ?? naam]);
  for (let i = 0; i < POGINGEN && mist().length > 0; i++) {
    await pyodide.loadPackage(mist(), { messageCallback: () => {}, errorCallback: () => {} });
  }
  return mist();
}
