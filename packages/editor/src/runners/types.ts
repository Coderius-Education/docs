import type { Fout, FoutUitleg } from '@coderius/shared/components/FoutMelding';
import type * as React from 'react';

// Een runner voert projectbestanden uit: Python via Pyodide, web via een
// preview-iframe, MicroPython via WebSerial. Nieuwe runtimes (zoals PHP-wasm)
// implementeren hetzelfde contract en pluggen in zonder UI-wijzigingen.

export type RunnerId = 'python' | 'web' | 'micropython' | 'play' | 'fastapi' | (string & {});

export type OutputEvent =
  | { kind: 'stdout' | 'stderr' | 'system'; text: string }
  | { kind: 'clear' }
  | { kind: 'rich'; node: React.ReactNode };

export type RunnerState = 'uninitialized' | 'loading' | 'ready' | 'running' | 'error';

export interface RunContext {
  files: Readonly<Record<string, string>>;
  entry: string;
  // Onzichtbare opzetcode (oefening-scaffolding) die vóór het entry-bestand
  // draait, in dezelfde globals — apart uitgevoerd zodat regelnummers in
  // tracebacks van de leerlingcode blijven kloppen.
  setup?: string;
  // De mappen die de leerling maakte en die (nog) leeg zijn: uit de paden
  // van de bestanden zijn ze niet af te leiden.
  mappen?: readonly string[];
  emit(ev: OutputEvent): void;
  // Runner-specifieke sessiedata voor de host-UI (bijv. web: het gebouwde
  // srcdoc voor de preview-iframe). PreviewComponent leest dit terug via
  // session.data.
  setData(key: string, value: unknown): void;
  // De melding boven de editor bij een fout (FoutMelding): de regel, het
  // bestand en de fout. Null haalt hem weg (web: een andere pagina). Een
  // nieuwe run begint zonder melding.
  meldFout?(fout: Fout | null): void;
  signal: AbortSignal;
}

export interface RunnerCapabilities {
  // Kan een lopend programma gestopt worden? (Python op de main thread: nee.)
  stop: boolean;
  // Toont de host een preview-paneel (PreviewComponent) naast de console?
  preview: boolean;
  // Heeft de runner een verbindingsknop nodig (ControlsComponent)? WebSerial
  // vereist een user-gesture, dus verbinden kan niet binnen run() gebeuren.
  connect: boolean;
  // Opnieuw uitvoeren (met debounce) bij elke wijziging? Voor live preview.
  autoRun: boolean;
}

export interface RunSessionApi {
  runner: Runner | null;
  runnerState: RunnerState;
  stateDetail: string | null;
  running: boolean;
  events: OutputEvent[];
  data: Record<string, unknown>;
  // De laatste fout sinds de run begon, voor de melding boven de editor.
  fout: Fout | null;
  run(
    files: Record<string, string>,
    entry: string,
    options?: { setup?: string; mappen?: readonly string[] },
  ): Promise<void>;
  // Een ander bestand draaien terwijl het programma doorloopt (Runner.runFile).
  runFile(
    files: Record<string, string>,
    bestand: string,
    options?: { mappen?: readonly string[] },
  ): Promise<void>;
  stop(): Promise<void>;
  clear(): void;
  // Er draait een bestand naast het programma (runFile).
  naastRunning: boolean;
  // Leegt de console en de sessiedata: bij het openen van een ander project.
  reset(): void;
}

export interface RunnerHostProps {
  session: RunSessionApi;
  // Alleen in de volledige IDE: knoppen om de preview als tablet of telefoon
  // te tonen (web-runner). In een les is daar geen ruimte voor.
  apparaten?: boolean;
  // De bestanden van het project zijn veranderd sinds de laatste run. Een
  // runner zonder live voorbeeld (FastAPI) zegt dan dat de wijziging nog niet
  // draait.
  verouderd?: boolean;
}

export interface Runner {
  readonly id: RunnerId;
  readonly label: string;
  // Bestandsextensie (zonder punt) -> Monaco language id, bijv. {py: 'python'}.
  readonly languages: Record<string, string>;
  readonly capabilities: RunnerCapabilities;
  init(onState: (state: RunnerState, detail?: string) => void): Promise<void>;
  run(ctx: RunContext): Promise<void>;
  // Draait één bestand naast wat er al loopt, zonder het te stoppen; ctx.entry
  // is dat bestand. Bij FastAPI: een script als tweede bezoeker van de app,
  // zoals in een tweede terminal op de eigen computer. De host toont er een
  // knop voor als het open bestand een ander .py-bestand is dan het startbestand.
  runFile?(ctx: RunContext): Promise<void>;
  stop?(): Promise<void>;
  // Een ander project: stop wat er van het vorige nog draait.
  reset?(): void;
  dispose(): void;
  PreviewComponent?: React.ComponentType<RunnerHostProps>;
  // Hoe de host het paneel van PreviewComponent noemt; zonder: Voorbeeld
  // (van een website). Play noemt het Spel.
  readonly previewLabel?: string;
  // Hoeveel ruimte het paneel krijgt naast de console (die 1 heeft); zonder:
  // evenveel. In het paneel API van FastAPI werkt de leerling, en de console
  // toont alleen een regel per verzoek.
  readonly previewAandeel?: number;
  // De editor laadt deze runner alvast zodra het project open staat, in plaats
  // van bij de eerste klik op Uitvoeren (useLaadVooraf). Bij FastAPI duurt dat
  // op een trage laptop een kwart minuut, en tot dan leest of typt de leerling.
  readonly laadVooraf?: boolean;
  // Een run die loopt, laat zich niet opnieuw starten: Ctrl+Enter doet dan
  // niets, zoals de knop Uitvoeren. Bij FastAPI liepen twee runs anders na
  // elkaar, met de uitvoer van main.py twee keer. Play start met Ctrl+Enter
  // juist opnieuw.
  readonly eenRunTegelijk?: boolean;
  // Waar de melding boven de editor naar linkt bij een fout: de pagina van
  // de cursus die deze taal leert (Python, play, web). Zonder: geen melding.
  readonly foutUitleg?: FoutUitleg;
  ControlsComponent?: React.ComponentType<RunnerHostProps>;
  // Optionele invoerregel onder de console (bijv. REPL-commando's typen).
  InputComponent?: React.ComponentType<RunnerHostProps>;
}
