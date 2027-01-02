import { BoardFS } from '@coderius/shared/micropython/bestanden';
import { friendlyError, isGeannuleerd } from '@coderius/shared/micropython/foutmeldingen';
import { SerialClient } from '@coderius/shared/micropython/serial';
import { type FormEvent, type ReactNode, useState, useSyncExternalStore } from 'react';
import { inhoudNaarBytes } from '../../vfs/bestanden';
import { type Fout, TracebackLezer } from '../fout';
import type { OutputEvent, RunContext, Runner, RunnerHostProps } from '../types';
import { UITLEG_PYTHON } from '../uitleg';
import styles from './styles.module.css';

type ConnState = 'disconnected' | 'connecting' | 'connected';

/**
 * Hoe de bestanden van het project op het board heten: het startbestand is
 * daar /main.py (zie run), de rest staat op zijn pad onder /. Code uit de
 * REPL heet <stdin> en hoort bij geen bestand: dan noemt de melding alleen
 * de fout.
 */
export function bordNamen(ctx: Pick<RunContext, 'files' | 'entry'>): Record<string, string> {
  const naam: Record<string, string> = {};
  for (const pad of Object.keys(ctx.files)) {
    naam[`/${pad}`] = pad;
    naam[pad] = pad;
  }
  naam['/main.py'] = ctx.entry;
  naam['main.py'] = ctx.entry;
  return naam;
}

/**
 * Alleen een fout in een bestand van het project geeft een melding: een fout
 * die de leerling in de REPL typte (<stdin>), hoort niet boven zijn code.
 */
export const vanProject = (fouten: Fout[]): Fout[] => fouten.filter((f) => f.bestand);

export function createMicroPythonRunner(): Runner {
  let client: SerialClient | null = null;
  let connState: ConnState = 'disconnected';
  let currentEmit: ((ev: OutputEvent) => void) | null = null;
  // De melding boven de editor: het board stuurt een fout als traceback in
  // de uitvoer, in stukken. Pas na de eerste run, want dan weet de lezer
  // welke bestanden van het project zijn.
  let currentMeld: RunContext['meldFout'] | null = null;
  let lezer: TracebackLezer | null = null;
  const listeners = new Set<() => void>();

  const setConnState = (next: ConnState) => {
    connState = next;
    for (const l of listeners) l();
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  const connect = async () => {
    if (!SerialClient.isSupported()) {
      currentEmit?.({
        kind: 'system',
        text: 'WebSerial wordt niet ondersteund in deze browser. Gebruik Chrome of Edge.\n',
      });
      return;
    }
    setConnState('connecting');
    try {
      client = new SerialClient();
      client.onData = (text) => {
        currentEmit?.({ kind: 'stdout', text });
        for (const f of vanProject(lezer?.lees(text) ?? [])) currentMeld?.(f);
      };
      client.onDisconnect = () => {
        client = null;
        setConnState('disconnected');
        currentEmit?.({ kind: 'system', text: 'Verbinding met het board verbroken.\n' });
      };
      await client.connect();
      setConnState('connected');
      currentEmit?.({ kind: 'system', text: 'Verbonden met het board.\n' });
    } catch (err) {
      client = null;
      setConnState('disconnected');
      // Annuleren van de poortkiezer is geen fout die aandacht verdient.
      if (!isGeannuleerd(err)) {
        currentEmit?.({ kind: 'system', text: `Verbinden mislukt. ${friendlyError(err)}\n` });
      }
    }
  };

  const disconnect = async () => {
    await client?.disconnect();
    client = null;
    setConnState('disconnected');
  };

  // Het uploaden dat nu loopt, en hoeveel runs daarop wachten.
  let bezig: Promise<void> | null = null;
  let wachtend = 0;

  const upload = async (ctx: RunContext) => {
    currentEmit = ctx.emit;
    currentMeld = ctx.meldFout;
    lezer = new TracebackLezer(() => Object.keys(ctx.files), bordNamen(ctx));
    const verbinding = client;
    if (!verbinding || connState !== 'connected') {
      ctx.emit({
        kind: 'system',
        text: 'Geen board verbonden. Klik eerst op "Verbinden met board".\n',
      });
      return;
    }
    ctx.emit({ kind: 'system', text: 'Programma stoppen en bestanden uploaden…\n' });
    try {
      await verbinding.interrupt();
      const board = new BoardFS(verbinding);
      for (const [path, content] of Object.entries(ctx.files)) {
        // Het entry-bestand wordt als /main.py geüpload zodat het ook na een
        // reset of losse voeding automatisch start.
        const target = path === ctx.entry ? '/main.py' : `/${path}`;
        // Een geüpload bestand (data:-URL) gaat als de echte bytes mee.
        await board.writeFile(target, inhoudNaarBytes(content));
      }
      // Wacht er al een volgende run, dan is herstarten voor niets: die begint
      // met Ctrl-C, en tijdens een herstart kan die verloren gaan.
      if (wachtend > 0) return;
      ctx.emit({ kind: 'system', text: 'Herstarten (soft reboot)…\n' });
      await verbinding.softReboot();
    } catch (err) {
      ctx.emit({ kind: 'stderr', text: `Uploaden mislukt. ${friendlyError(err)}\n` });
    }
  };

  function ControlsComponent(_props: RunnerHostProps): ReactNode {
    const state = useSyncExternalStore(subscribe, () => connState);
    return (
      <span className={styles.controls}>
        {state === 'connected' ? (
          <button type="button" className={styles.connectButton} onClick={() => void disconnect()}>
            Verbinding verbreken
          </button>
        ) : (
          <button
            type="button"
            className={styles.connectButton}
            disabled={state === 'connecting'}
            onClick={() => void connect()}
          >
            {state === 'connecting' ? 'Verbinden…' : 'Verbinden met board'}
          </button>
        )}
        <span className={styles.connState}>
          {state === 'connected' ? '● verbonden' : '○ niet verbonden'}
        </span>
      </span>
    );
  }

  function InputComponent(_props: RunnerHostProps): ReactNode {
    const state = useSyncExternalStore(subscribe, () => connState);
    const [line, setLine] = useState('');
    if (state !== 'connected') return null;
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (!client || !line.trim()) return;
      currentEmit?.({ kind: 'system', text: `>>> ${line}\n` });
      client.typeLine(line).catch((err) => {
        currentEmit?.({ kind: 'stderr', text: `Versturen mislukt. ${friendlyError(err)}\n` });
      });
      setLine('');
    };
    return (
      <form className={styles.replForm} onSubmit={submit}>
        <input
          className={styles.replInput}
          value={line}
          onChange={(e) => setLine(e.target.value)}
          placeholder="REPL-commando, bijv. print(1 + 1)"
          spellCheck={false}
        />
        <button type="submit" className={styles.connectButton}>
          Stuur
        </button>
      </form>
    );
  }

  return {
    id: 'micropython',
    label: 'MicroPython',
    languages: { py: 'python', txt: 'plaintext', json: 'json' },
    capabilities: { stop: true, preview: false, connect: true, autoRun: false },
    foutUitleg: UITLEG_PYTHON,
    // Een run is hier het uploaden en herstarten. Nog een keer Ctrl+Enter
    // onderbrak dat met Ctrl-C, en dan mislukten ze allebei.
    eenRunTegelijk: true,

    async init(onState) {
      onState('ready');
    },

    async run(ctx: RunContext) {
      // Wie tijdens het uploaden een ander project opent, kan daar meteen op
      // Uitvoeren drukken. Die run wacht: zijn Ctrl-C brak het uploaden af, en
      // dan stond geen van beide projecten op het board.
      if (bezig) {
        ctx.emit({ kind: 'system', text: 'Het vorige uploaden loopt nog. Even wachten…\n' });
        wachtend++;
        while (bezig) await bezig;
        wachtend--;
      }
      if (ctx.signal.aborted) return;
      bezig = upload(ctx).finally(() => {
        bezig = null;
      });
      await bezig;
    },

    async stop() {
      if (client) {
        await client.interrupt();
        currentEmit?.({ kind: 'system', text: 'Programma onderbroken (Ctrl-C).\n' });
      }
    },

    dispose() {
      currentEmit = null;
      currentMeld = null;
      lezer = null;
      void client?.disconnect();
      client = null;
    },

    ControlsComponent,
    InputComponent,
  };
}
