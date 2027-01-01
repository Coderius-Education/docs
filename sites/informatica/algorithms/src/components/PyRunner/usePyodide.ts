// Self-hosted under <baseUrl>pyodide/ so it works on school networks that
// block public CDNs. createConfig zet de runtime daar bij de build klaar uit
// node_modules; de matplotlib-wheels staan in static/pyodide/ (haal:wheels).
const DEFAULT_INDEX = '/pyodide/';

declare global {
  interface Window {
    // Bewust ruim getypeerd: @coderius/python-runner declareert dezelfde
    // global met zijn eigen (smallere) PyodideInterface, en twee verschillende
    // concrete types op een Window-property verdragen elkaar niet. Het echte
    // object kan allebei; elke gebruiker cast naar zijn eigen interface.
    loadPyodide?: (opts: { indexURL: string }) => Promise<unknown>;
    __pyodidePromise?: Promise<PyodideInterface>;
  }
}

export type PyodideInterface = {
  runPythonAsync: (
    code: string,
    options?: { globals?: unknown; filename?: string },
  ) => Promise<unknown>;
  setStdout: (opts: { batched: (s: string) => void }) => void;
  setStderr: (opts: { batched: (s: string) => void }) => void;
  loadPackage: (names: string | string[]) => Promise<void>;
  globals: { get: (key: string) => unknown };
  FS: unknown;
};

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error(`Kan ${src} niet laden`)));
      if ((existing as HTMLScriptElement).dataset.loaded === 'true') resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      // Weg met het script dat niet laadde: een volgende poging vond het
      // anders terug, wachtte op een load of error die al geweest was, en
      // het veld bleef op "Python wordt geladen" staan.
      script.remove();
      reject(new Error(`Kan ${src} niet laden`));
    };
    document.head.appendChild(script);
  });
}

export async function loadPyodideOnce(indexURL: string = DEFAULT_INDEX): Promise<PyodideInterface> {
  if (typeof window === 'undefined') {
    throw new Error('Pyodide kan alleen in de browser draaien');
  }
  if (window.__pyodidePromise) return window.__pyodidePromise;

  const base = indexURL.endsWith('/') ? indexURL : `${indexURL}/`;
  const promise = (async () => {
    try {
      await injectScript(`${base}pyodide.js`);
      if (!window.loadPyodide) {
        throw new Error('Pyodide-script geladen maar loadPyodide ontbreekt');
      }
      return (await window.loadPyodide({ indexURL: base })) as PyodideInterface;
    } catch (err) {
      // Drop the failed promise so the next call retries from scratch.
      window.__pyodidePromise = undefined;
      throw err;
    }
  })();
  window.__pyodidePromise = promise;
  return promise;
}

// Warm de Pyodide-singleton op zodra de browser idle is. Mag door elke runner
// bij mount worden aangeroepen: loadPyodideOnce dedupliceert de zware download
// via window.__pyodidePromise en loadPackage slaat al geladen wheels over.
// Fouten zijn hier bewust stil: de klik-route probeert het opnieuw omdat
// loadPyodideOnce een mislukte promise weggooit.
export function warmupPyodide(indexURL: string = DEFAULT_INDEX, packages?: string[]): void {
  if (typeof window === 'undefined') return;
  const start = () => {
    loadPyodideOnce(indexURL)
      .then((py) => (packages && packages.length > 0 ? py.loadPackage(packages) : undefined))
      .catch(() => {
        // Stil: de klik-route retryt.
      });
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 3000 });
  } else {
    window.setTimeout(start, 1000);
  }
}

// Is de download al gestart (of klaar)? Voor een eerlijk statusbericht.
export function hasPyodideStarted(): boolean {
  return typeof window !== 'undefined' && window.__pyodidePromise !== undefined;
}
