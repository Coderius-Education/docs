import {
  filterTraceback,
  foutInProject,
  getPyodide,
  openVerseMain,
  pyodideAdres,
  runPythonStream,
  sluitVerseMain,
} from '@coderius/python-runner/PyodideProvider';
import type { ReactNode } from 'react';
import { RESET_USER_MODULES, schrijfProject } from '../python/project';
import type { OutputEvent, RunContext, Runner, RunnerHostProps, RunnerState } from '../types';
import Paneel, { type Stand } from './Paneel';
import { BEZOEKER_MODULE, DRAAIT_APP, GEEN_APP_VOOR_SCRIPT, INSTALLEER_BEZOEKER } from './bezoeker';
import {
  CONTROLE,
  EXTRA,
  EXTRA_MAP,
  INSTALLEER,
  INSTALLEER_EXTRA,
  OPRUIMEN,
  PAKKETTEN,
  STOP,
  startCode,
  verzoekCode,
} from './server';
import {
  type Antwoord,
  type Fout,
  type Verzoek,
  browserHint,
  endpointsUit,
  foutTekst,
  logRegel,
} from './verzoek';

// Een project Python met FastAPI. In de browser is er geen server en geen
// poort: Uitvoeren draait main.py in Pyodide en zoekt de app erin, en het
// paneel API stuurt verzoeken naar die app zoals uvicorn dat zou doen
// (server.ts). Opnieuw uitvoeren is de server opnieuw starten: wat de app in
// zijn variabelen onthield, is dan weg.
//
// Pyodide draait op de hoofdthread, net als bij de Python-runner: een
// endpoint dat eindeloos loopt, laat het tabblad van de browser hangen.

/** Wat de runner onthoudt van de run waar de app uit komt. */
interface Lopend {
  emit(ev: OutputEvent): void;
  setData(key: string, value: unknown): void;
  entry: string;
}

/** De zin bij een database die de app aanmaakte: waar hij staat en hoe lang. */
export const databaseZin = (naam: string): string =>
  `De database ${naam} staat in het geheugen van de browser. Hij blijft staan als je opnieuw uitvoert, en is weg als je de pagina herlaadt.\n`;

export const GEEN_APP =
  'In je startbestand staat geen FastAPI-app. Maak er een met: app = FastAPI()';

/** De runner, met de weg naar de app erbij voor het paneel en voor de tests. */
export interface FastApiRunner extends Runner {
  /** Stuurt een verzoek naar de app; null als er geen app draait. */
  stuur(verzoek: Verzoek): Promise<Antwoord | null>;
}

export interface FastApiOpties {
  /**
   * Leest een bestand naast de runtime van Pyodide (een pakket uit EXTRA).
   * Zonder: van het adres van de site. De tests lezen van schijf.
   */
  lees?(naam: string): Promise<Uint8Array>;
}

async function leesVanSite(naam: string): Promise<Uint8Array> {
  const antwoord = await fetch(pyodideAdres(naam));
  if (!antwoord.ok) throw new Error(`${naam}: HTTP ${antwoord.status}`);
  return new Uint8Array(await antwoord.arrayBuffer());
}

// Een stroom met write() die naar de uitvoer van de editor schrijft: wat de
// app print terwijl hij een verzoek van een script beantwoordt.
const SCHRIJVER = `
class _NaarDeUitvoer:
    def __init__(self, schrijf):
        self.schrijf = schrijf
    def write(self, tekst):
        if tekst:
            self.schrijf(tekst)
        return len(tekst)
    def flush(self):
        pass
_NaarDeUitvoer`;

// Telt over alle runners heen. Per runner tellen gaf na FastAPI, een ander
// soort project en weer FastAPI opnieuw versie 1: het paneel zag geen nieuwe
// run, en bleef zeggen dat de app niet draaide.
let versie = 0;

export function createFastApiRunner({ lees = leesVanSite }: FastApiOpties = {}): FastApiRunner {
  // biome-ignore lint/suspicious/noExplicitAny: Pyodide levert geen TypeScript-types.
  let pyodide: any = null;
  let klaar = false;
  let lopend: Lopend | null = null;
  // De globals van de app die draait: een module __main__, die open blijft
  // zolang de app verzoeken krijgt. Met de echte __main__ terug faalde pickle
  // in een endpoint op een klasse uit main.py, en sqlitedict pickelt elke
  // waarde.
  let ruimte: ReturnType<typeof openVerseMain> | null = null;
  // Eén ding tegelijk in Python: een verzoek wacht op de run of het verzoek
  // ervoor, anders loopt de uitvoer van twee door elkaar.
  let rij: Promise<unknown> = Promise.resolve();

  const naElkaar = <T,>(werk: () => Promise<T>): Promise<T> => {
    const taak = rij.then(werk);
    rij = taak.catch(() => {});
    return taak;
  };

  /**
   * Uitvoer van Python naar de console van de editor. Die blijft staan zolang
   * de app draait, niet alleen tijdens een verzoek: wat een taak van de app
   * tussen twee verzoeken print (asyncio.create_task, een BackgroundTask),
   * raakte anders zoek of stond onder het volgende verzoek.
   */
  const zetUitvoer = (doel: Lopend) => {
    pyodide.setStdout({ batched: (t: string) => doel.emit({ kind: 'stdout', text: `${t}\n` }) });
    pyodide.setStderr({ batched: (t: string) => doel.emit({ kind: 'stderr', text: `${t}\n` }) });
  };
  const metUitvoer = <T,>(doel: Lopend, werk: () => Promise<T>): Promise<T> => {
    zetUitvoer(doel);
    return werk();
  };

  const stuur = (verzoek: Verzoek): Promise<Antwoord | null> => {
    // De app van nu. Een verzoek dat achter een run in de rij staat, was voor
    // de vorige app bedoeld: een POST kwam anders bij de nieuwe app uit,
    // terwijl het paneel zijn antwoord weggooide.
    const voor = lopend;
    return naElkaar(async () => {
      const doel = lopend;
      if (!pyodide || !doel || doel !== voor) return null;
      try {
        const ruw = await metUitvoer(doel, () =>
          pyodide.runPythonAsync(verzoekCode(JSON.stringify(verzoek))),
        );
        const antwoord = JSON.parse(ruw as string) as Antwoord & { geen_app?: boolean };
        if (antwoord.geen_app) return null;
        doel.emit({ kind: 'system', text: logRegel(verzoek, antwoord.status) });
        for (const naam of antwoord.databases ?? []) {
          doel.emit({ kind: 'system', text: databaseZin(naam) });
        }
        if (antwoord.afgebroken) {
          doel.emit({
            kind: 'system',
            text: `Na ${antwoord.afgebroken} seconden afgebroken: dit endpoint was nog niet klaar.\n`,
          });
        }
        if (antwoord.fout) {
          doel.emit({ kind: 'stderr', text: foutTekst(antwoord.fout, doel.entry) });
          const hint = browserHint(antwoord.fout.tekst);
          if (hint) doel.emit({ kind: 'system', text: `${hint}\n` });
        }
        return antwoord;
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        doel.emit({ kind: 'stderr', text: `${filterTraceback(raw)}\n` });
        return null;
      }
    });
  };

  /** Stopt de app die draait, en geeft de echte __main__ terug. */
  const stopApp = async (doel: Lopend | null): Promise<void> => {
    try {
      const werk = () => pyodide.runPythonAsync(STOP);
      const fout = JSON.parse(
        (await (doel ? metUitvoer(doel, werk) : werk())) as string,
      ) as Fout | null;
      // Een shutdown die omviel, zei eerst niets.
      if (fout && doel) {
        doel.emit({ kind: 'stderr', text: `Bij het stoppen: ${foutTekst(fout, doel.entry)}` });
      }
    } finally {
      pyodide.setStdout();
      pyodide.setStderr();
      if (ruimte) sluitVerseMain(pyodide, ruimte);
      ruimte = null;
      try {
        pyodide.runPython(OPRUIMEN);
      } catch {
        // Opruimen is een gunst, geen voorwaarde voor de volgende run.
      }
    }
  };

  const meld = (ev: OutputEvent) => lopend?.emit(ev);

  function PreviewComponent({ session, verouderd }: RunnerHostProps): ReactNode {
    return (
      <Paneel
        stand={session.data.fastapi as Stand | undefined}
        stuur={stuur}
        meld={meld}
        verouderd={verouderd}
      />
    );
  }

  return {
    id: 'fastapi',
    label: 'Python met FastAPI',
    previewLabel: 'API',
    previewAandeel: 2,
    eenRunTegelijk: true,
    languages: {
      py: 'python',
      html: 'html',
      css: 'css',
      js: 'javascript',
      json: 'json',
      txt: 'plaintext',
      csv: 'plaintext',
    },
    capabilities: { stop: false, preview: true, connect: false, autoRun: false },

    async init(onState: (state: RunnerState, detail?: string) => void) {
      if (klaar) {
        onState('ready');
        return;
      }
      try {
        onState('loading', 'Python laden…');
        pyodide = await getPyodide();
        onState('loading', 'FastAPI laden…');
        const extra = Promise.all(EXTRA.map(async (naam) => [naam, await lees(naam)] as const));
        // loadPackage gooit niet als een wheel niet aankomt (een schoolnetwerk
        // dat één bestand tegenhoudt): het meldt dat alleen. Zonder deze
        // controle was de runner "klaar" en zei de uitvoer daarna bij elke
        // run dat de editor het pakket niet kent.
        const mislukt: string[] = [];
        await pyodide.loadPackage(PAKKETTEN, {
          messageCallback: () => {},
          errorCallback: (melding: string) => mislukt.push(melding),
        });
        if (mislukt.length > 0) throw new Error(mislukt.join('\n'));
        pyodide.FS.mkdirTree(EXTRA_MAP);
        for (const [naam, bytes] of await extra) {
          pyodide.FS.writeFile(`${EXTRA_MAP}/${naam}`, bytes);
        }
        pyodide.runPython(INSTALLEER_EXTRA);
        pyodide.runPython(INSTALLEER);
        pyodide.runPython(INSTALLEER_BEZOEKER);
        pyodide.runPython(CONTROLE);
        klaar = true;
        onState('ready');
      } catch (err) {
        onState('error', 'FastAPI kon niet geladen worden. Controleer je internetverbinding.');
        throw err;
      }
    },

    run(ctx: RunContext) {
      return naElkaar(async () => {
        if (!klaar) throw new Error('Runner is niet geïnitialiseerd');
        // Afgebroken voordat hij aan de beurt was: de leerling opende een
        // ander project, of een nieuwere run staat al achter deze in de rij.
        if (ctx.signal?.aborted) return;
        const doel: Lopend = { emit: ctx.emit, setData: ctx.setData, entry: ctx.entry };
        lopend = doel;
        const zet = (stand: Omit<Stand, 'versie'>) => {
          versie += 1;
          ctx.setData('fastapi', { versie, ...stand } satisfies Stand);
        };

        // Eerst stopt de oude server (shutdown, taken), dan start de nieuwe:
        // zo ziet de code van de nieuwe main.py niets meer van de vorige.
        await stopApp(doel);

        schrijfProject(pyodide, ctx.files, ctx.entry, ctx.mappen);
        pyodide.runPython(RESET_USER_MODULES);

        const namespace = openVerseMain(pyodide);
        ruimte = namespace;
        let draait = false;
        try {
          const result = await runPythonStream(pyodide, ctx.files[ctx.entry] ?? '', {
            onStdout: (text: string) => ctx.emit({ kind: 'stdout', text }),
            onStderr: (text: string) => ctx.emit({ kind: 'stderr', text }),
            globals: namespace,
          });
          if (!result.ok) {
            // Met het bestand erbij: de fout kan in een bestand zitten dat
            // main.py importeert.
            const waar = foutInProject(result.ruw ?? '');
            const melding = waar
              ? foutTekst({ ...waar, functie: null }, ctx.entry)
              : `${result.error ?? ''}\n`;
            ctx.emit({ kind: 'stderr', text: melding });
            const hint = browserHint(result.error ?? '');
            if (hint) ctx.emit({ kind: 'system', text: `${hint}\n` });
            zet({ api: null, melding: 'Je app is niet gestart. De fout staat in de uitvoer.' });
            return;
          }

          const gestart = JSON.parse(
            (await metUitvoer(doel, () =>
              pyodide.runPythonAsync(startCode(ctx.entry), { globals: namespace }),
            )) as string,
          ) as {
            fout?: string;
            waar?: Fout;
            naam?: string;
            schema?: unknown;
            websockets?: string[];
            ruim?: Record<string, string[]>;
            databases?: string[];
            fout_schema?: string;
          };

          if (gestart.fout === 'geen-app') {
            // Geen fout: een los script (de proef met sqlitedict uit de les)
            // is gewoon klaar. Rood eronder las als "je script is stuk".
            ctx.emit({
              kind: 'system',
              text: `Je programma is klaar. In ${ctx.entry} staat geen FastAPI-app (app = FastAPI()), dus het paneel API blijft leeg.\n`,
            });
            zet({ api: null, melding: GEEN_APP });
            return;
          }
          if (gestart.fout) {
            if (gestart.waar) {
              ctx.emit({ kind: 'stderr', text: foutTekst(gestart.waar, ctx.entry) });
            }
            zet({
              api: null,
              melding:
                'Je app is niet gestart: het opstarten gaf een fout. Hij staat in de uitvoer.',
            });
            return;
          }

          const endpoints = endpointsUit(gestart.schema, gestart.ruim);
          // De lijst met endpoints komt uit het schema van de app. Lukt dat
          // schema niet (een model met een eigen klasse als veld), dan draait
          // de app wel: zonder deze melding zei de editor "nog geen
          // endpoints" over een app die gewoon antwoordt.
          if (gestart.fout_schema) {
            ctx.emit({
              kind: 'stderr',
              text: `De lijst met endpoints kon niet gemaakt worden: ${gestart.fout_schema}\n`,
            });
          }
          for (const naam of gestart.databases ?? []) {
            ctx.emit({ kind: 'system', text: databaseZin(naam) });
          }
          if (gestart.websockets?.length) {
            ctx.emit({
              kind: 'system',
              text: `WebSockets werken niet in de online editor: ${gestart.websockets.join(', ')} doet hier niets.\n`,
            });
          }
          ctx.emit({
            kind: 'system',
            text:
              endpoints.length > 0 || gestart.fout_schema
                ? 'Je app draait. Stuur een verzoek in het paneel API.\n'
                : 'Je app draait, maar heeft nog geen endpoints.\n',
          });
          zet({
            api: {
              naam: gestart.naam ?? 'app',
              endpoints,
              ...(gestart.fout_schema ? { zonderSchema: true } : {}),
            },
            melding: null,
          });
          draait = true;
        } finally {
          // Zonder app heeft niemand de globals meer nodig.
          if (!draait) await stopApp(doel);
        }
      });
    },

    // Een script naast de app, als tweede bezoeker (bezoeker.ts): zoals
    // python script.py in een tweede terminal, terwijl de server loopt. De app
    // blijft de versie van de laatste run, net als een server die je niet
    // opnieuw start; wat hij bij een verzoek van het script print, staat
    // grijs in de uitvoer, zoals in de terminal van de server.
    runFile(ctx: RunContext) {
      return naElkaar(async () => {
        if (!klaar) throw new Error('Runner is niet geïnitialiseerd');
        if (ctx.signal?.aborted) return;
        schrijfProject(pyodide, ctx.files, ctx.entry, ctx.mappen);
        ctx.emit({
          kind: 'system',
          text: pyodide.runPython(DRAAIT_APP)
            ? `${ctx.entry} draait naast je app.\n`
            : `${GEEN_APP_VOOR_SCRIPT}\n`,
        });
        const bezoeker = pyodide.pyimport(BEZOEKER_MODULE);
        const Schrijver = pyodide.runPython(SCHRIJVER);
        const uitvoer = Schrijver((tekst: string) => ctx.emit({ kind: 'system', text: tekst }));
        Schrijver.destroy();
        bezoeker.server_uit = uitvoer;
        const globals = pyodide.runPython('dict()');
        globals.set('__name__', '__main__');
        globals.set('__file__', ctx.entry);
        try {
          const result = await runPythonStream(pyodide, ctx.files[ctx.entry] ?? '', {
            onStdout: (text: string) => ctx.emit({ kind: 'stdout', text }),
            onStderr: (text: string) => ctx.emit({ kind: 'stderr', text }),
            globals,
          });
          if (!result.ok) {
            const waar = foutInProject(result.ruw ?? '');
            ctx.emit({
              kind: 'stderr',
              text: waar
                ? foutTekst({ ...waar, functie: null }, ctx.entry)
                : `${result.error ?? ''}\n`,
            });
            const hint = browserHint(result.error ?? '');
            if (hint) ctx.emit({ kind: 'system', text: `${hint}\n` });
          }
        } finally {
          bezoeker.server_uit = null;
          uitvoer.destroy();
          bezoeker.destroy();
          globals.destroy();
        }
      });
    },

    dispose() {
      lopend = null;
      // De Pyodide-singleton blijft leven voor andere editors op de pagina;
      // de app niet.
      if (klaar) void naElkaar(() => stopApp(null)).catch(() => {});
    },

    PreviewComponent,
    stuur,
  };
}
