import {
  filterTraceback,
  foutInProject,
  getPyodide,
  openVerseMain,
  pyodideAdres,
  runPythonStream,
  sluitVerseMain,
} from '@coderius/python-runner/PyodideProvider';
import type { Fout as FoutMelding } from '@coderius/shared/components/FoutMelding';
import type { ReactNode } from 'react';
import { isVerouderd } from '../../components/ProjectEditor/verouderd';
import { foutVanRun, meldingVan, plekVan } from '../fout';
import {
  PROJECTMAP,
  RESET_USER_MODULES,
  controleerNamen,
  onthoudGeschreven,
  schrijfProject,
} from '../python/project';
import { laadWheels } from '../python/wheels';
import type { OutputEvent, RunContext, Runner, RunnerHostProps, RunnerState } from '../types';
import { UITLEG_PYTHON } from '../uitleg';
import Paneel, { type Stand } from './Paneel';
import { type Bewaking, GRENS_APP, GRENS_SCRIPT, maakBewaking } from './bewaking';
import { BEZOEKER_MODULE, DRAAIT_APP, GEEN_APP_VOOR_SCRIPT, INSTALLEER_BEZOEKER } from './bezoeker';
import {
  CONTROLE,
  DATABASES,
  EXTRA,
  EXTRA_MAP,
  EXTRA_VEILIGHEID,
  INSTALLEER,
  INSTALLEER_EXTRA,
  OPRUIMEN,
  PAKKETTEN,
  PAKKETTEN_VEILIGHEID,
  STOP,
  gooiWegCode,
  startCode,
  vanDeEditor,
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

/** Een fout van de app (verzoek.ts) als melding boven de editor. */
const alsMelding = (fout: Fout, entry: string): FoutMelding | null =>
  meldingVan(fout.tekst, fout.regel, plekVan(fout.regel, fout.bestand, entry));

// Een project Python met FastAPI. In de browser is er geen server en geen
// poort: Uitvoeren draait main.py in Pyodide en zoekt de app erin, en het
// paneel API stuurt verzoeken naar die app zoals uvicorn dat zou doen
// (server.ts). Opnieuw uitvoeren is de server opnieuw starten: wat de app in
// zijn variabelen onthield, is dan weg.
//
// Pyodide draait op de hoofdthread, net als bij de Python-runner. Code die
// eindeloos rekent, houdt de browser vast tot de grens van bewaking.ts.

/** Wat de runner onthoudt van de run waar de app uit komt. */
interface Lopend {
  emit(ev: OutputEvent): void;
  meldFout?(fout: FoutMelding | null): void;
  setData(key: string, value: unknown): void;
  entry: string;
  /** De bestanden zoals de app ze draait: een script naast de app ziet zo dat de app veranderd is. */
  files: Readonly<Record<string, string>>;
}

/** De zin bij een verzoek dat de tijdgrens haalde. */
export const afgebrokenZin = (seconden: number): string =>
  `Na ${seconden} seconden afgebroken: dit endpoint was nog niet klaar.\n`;

/** De zin bij een database die de app aanmaakte: waar hij staat en hoe lang. */
export const databaseZin = (naam: string): string =>
  `De database ${naam} staat in het geheugen van de browser. Hij blijft staan als je opnieuw uitvoert, en is weg als je de pagina herlaadt. Weggooien kan onderaan het paneel API.\n`;

export const GEEN_APP =
  'In je startbestand staat geen FastAPI-app. Maak er een met: app = FastAPI()';

/** De runner, met de weg naar de app erbij voor het paneel en voor de tests. */
export interface FastApiRunner extends Runner {
  /** Stuurt een verzoek naar de app; null als er geen app draait. */
  stuur(verzoek: Verzoek): Promise<Antwoord | null>;
  /** De databases in het project, en er een weggooien (het paneel toont ze). */
  databases: {
    lijst(): Promise<string[]>;
    weg(naam: string): Promise<void>;
    luister(f: () => void): () => void;
  };
}

export interface FastApiOpties {
  /**
   * Leest een bestand naast de runtime van Pyodide (een pakket uit EXTRA).
   * Zonder: van het adres van de site. De tests lezen van schijf.
   */
  lees?(naam: string): Promise<Uint8Array>;
  /** Hoe lang code achter elkaar mag rekenen, in ms (bewaking.ts). Een test wacht geen tien seconden. */
  grenzen?: { app: number; script: number };
}

async function leesVanSite(naam: string): Promise<Uint8Array> {
  const antwoord = await fetch(pyodideAdres(naam));
  if (!antwoord.ok) throw new Error(`${naam}: HTTP ${antwoord.status}`);
  return new Uint8Array(await antwoord.arrayBuffer());
}

/** Wat de editor zegt als het script praat met een app waarvan de code veranderd is. */
export const oudeApp = (): string =>
  'Let op: je app is veranderd sinds Uitvoeren. Je script praat met de oude versie van je app. Druk eerst op Uitvoeren als je de nieuwe wilt.';

/**
 * Schrijft de .py-bestanden van het project naar Pyodide, voor een script
 * naast de app, zoals ze in de editor staan: het script zelf (`__file__`
 * bestaat dan) en een buurbestand dat het importeert. Ook main.py, maar de
 * app draait de versie van Uitvoeren, net als een server die je niet opnieuw
 * start. Wat de app zelf schreef (een database, een .json), blijft staan.
 */
function schrijfCode(
  // biome-ignore lint/suspicious/noExplicitAny: Pyodide levert geen TypeScript-types.
  pyodide: any,
  files: Readonly<Record<string, string>>,
): void {
  controleerNamen(files);
  for (const [pad, inhoud] of Object.entries(files)) {
    if (!pad.endsWith('.py')) continue;
    const delen = pad.split('/');
    if (delen.length > 1) pyodide.FS.mkdirTree(`${PROJECTMAP}/${delen.slice(0, -1).join('/')}`);
    pyodide.FS.writeFile(`${PROJECTMAP}/${pad}`, inhoud);
  }
  // Zodat de volgende Uitvoeren een bestand opruimt dat alleen via een script
  // in Pyodide kwam en daarna uit het project verdween.
  onthoudGeschreven(
    pyodide,
    Object.keys(files).filter((pad) => pad.endsWith('.py')),
  );
}

// Telt over alle runners heen. Per runner tellen gaf na FastAPI, een ander
// soort project en weer FastAPI opnieuw versie 1: het paneel zag geen nieuwe
// run, en bleef zeggen dat de app niet draaide.
let versie = 0;

export function createFastApiRunner({
  lees = leesVanSite,
  grenzen = { app: GRENS_APP, script: GRENS_SCRIPT },
}: FastApiOpties = {}): FastApiRunner {
  // biome-ignore lint/suspicious/noExplicitAny: Pyodide levert geen TypeScript-types.
  let pyodide: any = null;
  let klaar = false;
  let bewaking: Bewaking | null = null;
  // Het laden dat nu loopt. De editor begint ermee zodra het project open
  // staat; een klik op Uitvoeren wacht dan op dezelfde keer laden, en ziet
  // vanaf dat moment hoever het is.
  let laden: Promise<void> | null = null;
  let fase = '';
  const kijkers = new Set<(state: RunnerState, detail?: string) => void>();
  const meldFase = (nu: string) => {
    fase = nu;
    for (const kijk of kijkers) kijk('loading', nu);
  };
  let lopend: Lopend | null = null;
  // De globals van de app die draait: een module __main__, die open blijft
  // zolang de app verzoeken krijgt. Met de echte __main__ terug faalde pickle
  // in een endpoint op een klasse uit main.py, en sqlitedict pickelt elke
  // waarde.
  let ruimte: ReturnType<typeof openVerseMain> | null = null;
  // Eén ding tegelijk in Python: een verzoek wacht op de run of het verzoek
  // ervoor, anders loopt de uitvoer van twee door elkaar.
  let rij: Promise<unknown> = Promise.resolve();
  // Stop gedrukt terwijl een script naast de app draait.
  let stopNaast = false;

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
          pyodide.runPythonAsync(verzoekCode(JSON.stringify(verzoek)), vanDeEditor()),
        );
        const antwoord = JSON.parse(ruw as string) as Antwoord & { geen_app?: boolean };
        if (antwoord.geen_app) return null;
        doel.emit({ kind: 'system', text: logRegel(verzoek, antwoord.status) });
        for (const naam of antwoord.databases ?? []) {
          doel.emit({ kind: 'system', text: databaseZin(naam) });
        }
        if (antwoord.afgebroken)
          doel.emit({ kind: 'system', text: afgebrokenZin(antwoord.afgebroken) });
        if (antwoord.fout) {
          doel.emit({ kind: 'stderr', text: foutTekst(antwoord.fout, doel.entry) });
          doel.meldFout?.(alsMelding(antwoord.fout, doel.entry));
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
      // Ook een shutdown kan een lus hebben die nooit stopt.
      bewaking?.aan(grenzen.app);
      const werk = () => pyodide.runPythonAsync(STOP, vanDeEditor());
      const fout = JSON.parse(
        (await (doel ? metUitvoer(doel, werk) : werk())) as string,
      ) as Fout | null;
      // Een shutdown die omviel, zei eerst niets.
      if (fout && doel) {
        doel.emit({ kind: 'stderr', text: `Bij het stoppen: ${foutTekst(fout, doel.entry)}` });
      }
    } finally {
      bewaking?.uit();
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

  /** Laadt Python, FastAPI en de rest. Mislukt het, dan begint een volgende keer met wat er mist. */
  const laad = async (): Promise<void> => {
    meldFase('Python laden…');
    pyodide = await getPyodide();
    meldFase('FastAPI laden…');
    // Elk bestand met zijn uitkomst: een dat mislukt terwijl de wheels nog
    // laden, was anders een fout die niemand opving.
    const extra = Promise.allSettled(
      [...EXTRA, ...EXTRA_VEILIGHEID].map(async (naam) => [naam, await lees(naam)] as const),
    );
    const mist = await laadWheels(pyodide, PAKKETTEN);
    // Wat alleen de route Veiligheid nodig heeft, mag ontbreken.
    await laadWheels(pyodide, PAKKETTEN_VEILIGHEID);
    pyodide.FS.mkdirTree(EXTRA_MAP);
    const gehaald = new Set<string>();
    for (const uitkomst of await extra) {
      if (uitkomst.status !== 'fulfilled') continue;
      const [naam, bytes] = uitkomst.value;
      pyodide.FS.writeFile(`${EXTRA_MAP}/${naam}`, bytes);
      gehaald.add(naam);
    }
    mist.push(...EXTRA.filter((naam) => !gehaald.has(naam)));
    if (mist.length > 0) {
      throw new Error(
        `${mist.join(', ')} kwam niet aan. Controleer je internetverbinding en druk nog eens op Uitvoeren. Lukt het dan nog niet, dan houdt het netwerk het bestand misschien tegen.`,
      );
    }
    pyodide.runPython(INSTALLEER_EXTRA);
    pyodide.runPython(INSTALLEER);
    pyodide.runPython(INSTALLEER_BEZOEKER);
    pyodide.runPython(CONTROLE);
    bewaking = maakBewaking(pyodide);
    klaar = true;
  };

  const meld = (ev: OutputEvent) => lopend?.emit(ev);

  // De databases in het project: het paneel toont ze, met Gooi weg. De
  // bestandenlijst toont ze niet, en de lessen van Wachtwoorden laten de
  // leerling gebruikers.db weggooien.
  // Wie wil weten dat de databases veranderd kunnen zijn: na een script.
  // Het paneel ververste zijn lijst alleen na een run of een antwoord, en de
  // uitvoer zei "Weggooien kan onderaan het paneel API" terwijl daar niets stond.
  const luisteraars = new Set<() => void>();
  const databases = {
    luister: (f: () => void) => {
      luisteraars.add(f);
      return () => {
        luisteraars.delete(f);
      };
    },
    lijst: () =>
      naElkaar(async () =>
        klaar ? (JSON.parse(pyodide.runPython(DATABASES) as string) as string[]) : [],
      ),
    weg: (naam: string) =>
      naElkaar(async () => {
        if (!klaar || !pyodide.runPython(gooiWegCode(naam))) return;
        lopend?.emit({ kind: 'system', text: `${naam} is weggegooid.\n` });
      }),
  };

  function PreviewComponent({ session, verouderd }: RunnerHostProps): ReactNode {
    return (
      <Paneel
        stand={session.data.fastapi as Stand | undefined}
        stuur={stuur}
        meld={meld}
        databases={databases}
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
    // Geen Stop tijdens Uitvoeren: de app start of hij stopt na de tijdgrens.
    // Een script naast de app heeft wel een Stop (de knop staat er zolang het
    // draait): zijn volgende verzoek stopt met KeyboardInterrupt, zoals Ctrl+C
    // (bezoeker.ts). Een lus zonder verzoeken stopt op de grens (bewaking.ts).
    capabilities: { stop: false, preview: true, connect: false, autoRun: false },
    foutUitleg: UITLEG_PYTHON,

    laadVooraf: true,

    async init(onState: (state: RunnerState, detail?: string) => void) {
      if (klaar) {
        onState('ready');
        return;
      }
      kijkers.add(onState);
      try {
        if (laden) onState('loading', fase);
        else {
          laden = laad().finally(() => {
            laden = null;
          });
        }
        await laden;
        onState('ready');
      } catch (err) {
        onState('error', 'FastAPI kon niet geladen worden. Controleer je internetverbinding.');
        throw err;
      } finally {
        kijkers.delete(onState);
      }
    },

    run(ctx: RunContext) {
      return naElkaar(async () => {
        if (!klaar) throw new Error('Runner is niet geïnitialiseerd');
        // Afgebroken voordat hij aan de beurt was: de leerling opende een
        // ander project, of een nieuwere run staat al achter deze in de rij.
        if (ctx.signal?.aborted) return;
        const doel: Lopend = {
          emit: ctx.emit,
          meldFout: ctx.meldFout,
          setData: ctx.setData,
          entry: ctx.entry,
          files: ctx.files,
        };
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
        // Tot de app stopt (stopApp): ook elk verzoek en elke taak van de app.
        bewaking?.aan(grenzen.app);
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
            ctx.meldFout?.(foutVanRun(result.ruw ?? '', ctx.entry));
            const hint = browserHint(result.error ?? '');
            if (hint) ctx.emit({ kind: 'system', text: `${hint}\n` });
            zet({ api: null, melding: 'Je app is niet gestart. De fout staat in de uitvoer.' });
            return;
          }

          const gestart = JSON.parse(
            (await metUitvoer(doel, () =>
              pyodide.runPythonAsync(startCode(ctx.entry), {
                globals: namespace,
                ...vanDeEditor(),
              }),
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
            beperkt?: boolean;
            verborgen?: boolean;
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
              ctx.meldFout?.(alsMelding(gestart.waar, ctx.entry));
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
              ...(gestart.beperkt ? { beperkt: true } : {}),
              ...(gestart.verborgen ? { verborgen: true } : {}),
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
    // opnieuw start. Elk verzoek van het script staat als regel in de
    // uitvoer (GET / → 200 OK), en wat de app daarbij print ook: hier is er
    // één uitvoer, waar thuis twee terminals naast elkaar staan.
    runFile(ctx: RunContext) {
      const klaarMetScript = () => {
        for (const f of luisteraars) f();
      };
      return naElkaar(async () => {
        if (!klaar) throw new Error('Runner is niet geïnitialiseerd');
        if (ctx.signal?.aborted) return;
        stopNaast = false;
        // Alleen de code: een bestand met gegevens (een .json, een database)
        // houdt wat de app erin schreef, zoals op de eigen computer.
        schrijfCode(pyodide, ctx.files);
        const app = lopend;
        const draait = Boolean(pyodide.runPython(DRAAIT_APP));
        if (draait) ctx.emit({ kind: 'system', text: `${ctx.entry} draait naast je app.\n` });
        // Ook een bestand dat de app importeert (rekenen.py), niet alleen main.py.
        if (draait && app && isVerouderd(app.files, ctx.files, app.entry)) {
          ctx.emit({ kind: 'system', text: `${oudeApp()}\n` });
        }
        const bezoeker = pyodide.pyimport(BEZOEKER_MODULE);
        bezoeker.meld = (tekst: string) => {
          const v = JSON.parse(tekst) as {
            methode: string;
            pad: string;
            status: number;
            fout: Fout | null;
            databases: string[];
            afgebroken: number | null;
          };
          ctx.emit({
            kind: 'system',
            text: logRegel({ methode: v.methode, pad: v.pad } as Verzoek, v.status),
          });
          for (const naam of v.databases) ctx.emit({ kind: 'system', text: databaseZin(naam) });
          if (v.afgebroken) ctx.emit({ kind: 'system', text: afgebrokenZin(v.afgebroken) });
          if (v.fout) {
            ctx.emit({ kind: 'stderr', text: foutTekst(v.fout, app?.entry ?? 'main.py') });
            ctx.meldFout?.(alsMelding(v.fout, app?.entry ?? 'main.py'));
            const hint = browserHint(v.fout.tekst);
            if (hint) ctx.emit({ kind: 'system', text: `${hint}\n` });
          }
        };
        bezoeker.gestopt = () => stopNaast;
        let geenAppGemeld = false;
        bezoeker.geen_app = () => {
          if (geenAppGemeld) return;
          geenAppGemeld = true;
          ctx.emit({ kind: 'system', text: `${GEEN_APP_VOOR_SCRIPT}\n` });
        };
        bezoeker.actief = true;
        const pad = `${PROJECTMAP}/${ctx.entry}`;
        const map = pad.slice(0, pad.lastIndexOf('/'));
        const globals = pyodide.runPython('dict()');
        globals.set('__name__', '__main__');
        globals.set('__file__', pad);
        // Zoals python scripts/meet.py: de map van het script staat vooraan in
        // sys.path. In Python zelf: pop(0) op de lijst vanuit JavaScript is de
        // pop van JavaScript, en haalde het laatste weg (site-packages).
        const mapPy = JSON.stringify(map);
        pyodide.runPython(`import sys as _sys\n_sys.path.insert(0, ${mapPy})\ndel _sys`);
        bezoeker.scheid(PROJECTMAP);
        bewaking?.aan(grenzen.script);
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
            ctx.meldFout?.(foutVanRun(result.ruw ?? '', ctx.entry));
            const hint = browserHint(result.error ?? '');
            if (hint) ctx.emit({ kind: 'system', text: `${hint}\n` });
          }
        } finally {
          // Terug naar de app, als die nog draait.
          if (draait) bewaking?.aan(grenzen.app);
          else bewaking?.uit();
          pyodide.runPython(
            `import sys as _sys\nif ${mapPy} in _sys.path: _sys.path.remove(${mapPy})\ndel _sys`,
          );
          bezoeker.meld = null;
          bezoeker.gestopt = null;
          bezoeker.geen_app = null;
          bezoeker.actief = false;
          bezoeker.herstel(PROJECTMAP);
          bezoeker.destroy();
          globals.destroy();
          // runPythonStream zet de uitvoer van Python terug op de standaard.
          // Wat de app daarna print (een taak, een BackgroundTask), hoort
          // weer in de uitvoer van de editor, zolang hij draait.
          if (lopend) zetUitvoer(lopend);
        }
      }).finally(klaarMetScript);
    },

    stop() {
      stopNaast = true;
      return Promise.resolve();
    },

    // Een ander project: de app van het vorige stopt, zoals een server die je
    // afsluit. Een script in het nieuwe project kreeg anders zijn antwoorden.
    reset() {
      lopend = null;
      stopNaast = true;
      if (klaar) void naElkaar(() => stopApp(null)).catch(() => {});
    },

    dispose() {
      lopend = null;
      // De Pyodide-singleton blijft leven voor andere editors op de pagina;
      // de app niet.
      if (klaar) void naElkaar(() => stopApp(null)).catch(() => {});
    },

    PreviewComponent,
    stuur,
    databases,
  };
}
