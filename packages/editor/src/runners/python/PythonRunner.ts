import {
  foutInProject,
  getPyodide,
  openVerseMain,
  runPythonStream,
  sluitVerseMain,
} from '@coderius/python-runner/PyodideProvider';
import { foutVanRun } from '../fout';
import type { RunContext, Runner, RunnerState } from '../types';
import { UITLEG_PYTHON } from '../uitleg';
import { laadPakketten, teLaden } from './pakketten';
import { RESET_USER_MODULES, schrijfProject } from './project';

export function createPythonRunner(): Runner {
  // biome-ignore lint/suspicious/noExplicitAny: Pyodide levert geen TypeScript-types.
  let pyodide: any = null;

  return {
    id: 'python',
    label: 'Python',
    foutUitleg: UITLEG_PYTHON,
    languages: { py: 'python', txt: 'plaintext', json: 'json', csv: 'plaintext' },
    capabilities: {
      // Pyodide draait op de main thread; hard stoppen vergt een worker met
      // SharedArrayBuffer (COOP/COEP-headers) — bewust buiten v1 gehouden.
      stop: false,
      preview: false,
      connect: false,
      autoRun: false,
    },

    async init(onState: (state: RunnerState, detail?: string) => void) {
      if (pyodide) {
        onState('ready');
        return;
      }
      onState('loading', 'Python laden…');
      try {
        pyodide = await getPyodide();
        onState('ready');
      } catch (err) {
        onState('error', 'Python kon niet geladen worden. Controleer je internetverbinding.');
        throw err;
      }
    },

    async run(ctx: RunContext) {
      if (!pyodide) throw new Error('Runner is niet geïnitialiseerd');

      schrijfProject(pyodide, ctx.files, ctx.entry, ctx.mappen);
      pyodide.runPython(RESET_USER_MODULES);

      // scikit-learn en wat het nodig heeft, alleen als het project ze importeert.
      const melding = (text: string) => ctx.emit({ kind: 'system', text });
      if (!(await laadPakketten(pyodide, teLaden(ctx.files), melding))) return;

      // Elke run start met schone globals, zodat variabelen van een vorige
      // run niet stiekem blijven bestaan: een verse module __main__, zodat
      // ook pickle een klasse uit de code van de leerling vindt.
      const namespace = openVerseMain(pyodide);
      const stream = {
        onStdout: (text: string) => ctx.emit({ kind: 'stdout', text }),
        onStderr: (text: string) => ctx.emit({ kind: 'stderr', text }),
        globals: namespace,
      };

      try {
        if (ctx.setup) {
          const setupResult = await runPythonStream(pyodide, ctx.setup, stream);
          if (!setupResult.ok) {
            ctx.emit({
              kind: 'system',
              text: 'Er ging iets mis in de opzetcode van deze opdracht.\n',
            });
            return;
          }
        }

        const entryCode = ctx.files[ctx.entry] ?? '';
        const result = await runPythonStream(pyodide, entryCode, stream);
        if (!result.ok && result.error) {
          // Een fout in een bestand dat het startbestand importeert, noemt
          // dat bestand: zonder stond er de regel van de import.
          const waar = foutInProject(result.ruw ?? '');
          const melding = waar?.bestand
            ? `Fout op regel ${waar.regel} van ${waar.bestand}\n${waar.tekst}`
            : result.error;
          ctx.emit({ kind: 'stderr', text: `${melding}\n` });
          ctx.meldFout?.(foutVanRun(result.ruw ?? '', ctx.entry));
        }
      } finally {
        sluitVerseMain(pyodide, namespace);
      }
    },

    dispose() {
      // De Pyodide-singleton blijft leven voor andere editors op de pagina.
    },
  };
}
