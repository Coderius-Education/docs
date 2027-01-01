import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { TracebackLezer } from '../fout';
import type { RunContext, Runner } from '../types';
import { UITLEG_PLAY } from '../uitleg';
import styles from '../web/styles.module.css';
import { type SpelerStatus, Verbinding, playSpelerUrl, spelerStatus } from './verbinding';

// Hoe lang de editor wacht tot de spelerpagina er is. De pagina zelf laadt
// snel; Pyodide en play laden daarna in de zandbak, en een run wacht daar
// vanzelf op (de zandbak zet "Python laden..." op het canvas).
const WACHT_OP_SPELER_MS = 20_000;
const HALLO_ELKE_MS = 250;

export function createPlayRunner(): Runner {
  let iframe: HTMLIFrameElement | null = null;
  let hallo = 0;
  // Sinds wanneer het iframe de spelerpagina laadt: het vak wacht zo lang op
  // hallo voordat het zegt dat de speler niet laadt.
  let laadBegin = Date.now();
  const herkomst = () => new URL(playSpelerUrl(), window.location.href).origin;
  const verbinding = new Verbinding(
    (bericht) => iframe?.contentWindow?.postMessage(bericht, herkomst()),
    herkomst,
  );

  const onMessage = (e: MessageEvent) => {
    if (!iframe || e.source !== iframe.contentWindow) return;
    verbinding.ontvang(e.origin, e.data);
  };
  // Meteen luisteren, niet pas bij de eerste run (init): de speler zegt
  // hallo zodra hij geladen is, en dat antwoord mag niet verloren gaan.
  window.addEventListener('message', onMessage);

  // De pagina luistert pas na het hydrateren van React, wat na `load` kan
  // komen: daarom hallo tot hij antwoordt.
  const begroet = () => {
    laadBegin = Date.now();
    window.clearInterval(hallo);
    verbinding.opnieuw();
    const tot = Date.now() + WACHT_OP_SPELER_MS;
    hallo = window.setInterval(() => {
      if (verbinding.aanwezig || Date.now() > tot) window.clearInterval(hallo);
      else verbinding.zegHallo();
    }, HALLO_ELKE_MS);
    verbinding.zegHallo();
  };

  function PreviewComponent(): ReactNode {
    const ref = useCallback((el: HTMLIFrameElement | null) => {
      iframe = el;
      if (!el) verbinding.stop();
    }, []);
    // Het iframe is pas te zien als de speler hallo zei: laadt daar iets
    // anders (een foutpagina, een pagina van play uit een oude service
    // worker), dan stond eerst een website in het vak van het spel.
    const [status, setStatus] = useState<SpelerStatus>(() =>
      verbinding.aanwezig ? 'klaar' : 'laden',
    );
    // Blijft kijken zolang het vak er staat: herlaadt het iframe, dan is de
    // speler er even niet; zegt hij later alsnog hallo, dan is hij er weer.
    useEffect(() => {
      laadBegin = Date.now();
      const kijk = window.setInterval(() => {
        setStatus(spelerStatus(verbinding.aanwezig, Date.now() - laadBegin, WACHT_OP_SPELER_MS));
      }, 200);
      return () => window.clearInterval(kijk);
    }, []);
    return (
      <div className={styles.kolom}>
        <div className={styles.volleRuimte} style={{ position: 'relative', background: '#1a1a2e' }}>
          {status !== 'klaar' && (
            <output
              style={{
                position: 'absolute',
                inset: 0,
                margin: 0,
                display: 'grid',
                placeItems: 'center',
                padding: '1rem',
                textAlign: 'center',
                color: '#e6e6f0',
                fontSize: '0.9rem',
              }}
            >
              {status === 'laden'
                ? 'Speler laden…'
                : 'De speler van play laadt niet. Ververs de pagina en probeer het opnieuw.'}
            </output>
          )}
          <iframe
            ref={ref}
            className={styles.preview}
            style={{ background: '#1a1a2e', visibility: status === 'klaar' ? 'visible' : 'hidden' }}
            title="Je spel"
            // Geen sandbox: de spelerpagina is een pagina van play zelf, en
            // zet de code van de leerling in haar eigen zandbak (zonder
            // allow-same-origin, net als de speeltuinen van play).
            src={playSpelerUrl()}
            allow="autoplay; fullscreen; gamepad"
            onLoad={begroet}
          />
        </div>
      </div>
    );
  }

  return {
    id: 'play',
    label: 'Python met play',
    previewLabel: 'Spel',
    foutUitleg: UITLEG_PLAY,
    languages: { py: 'python', txt: 'plaintext', json: 'json', csv: 'plaintext' },
    capabilities: { stop: true, preview: true, connect: false, autoRun: false },

    async init(onState) {
      onState('ready');
    },

    async run(ctx: RunContext) {
      // Stopte de speler met antwoorden (de pagina werd niet op tijd geladen),
      // dan opnieuw vragen: de leerling drukt nu op Uitvoeren.
      if (!verbinding.aanwezig && iframe) begroet();
      if (!(await verbinding.wachtTotAanwezig(WACHT_OP_SPELER_MS))) {
        throw new Error('De speler van play laadt niet. Ververs de pagina en probeer het opnieuw.');
      }
      if (ctx.signal.aborted) return;
      // Een spel loopt tot de leerling op Stop drukt of opnieuw start; zolang
      // blijft de run open, zodat de knop Stop er staat.
      // Een fout komt als traceback, regel voor regel: de melding boven de
      // editor komt als hij compleet is, met de regel in het bestand van het
      // project waar het misging (netteMelding van de speler noemt ze bij
      // hun naam).
      const lezer = new TracebackLezer(() => Object.keys(ctx.files));
      await new Promise<void>((klaar) => {
        verbinding.start(ctx.files, ctx.entry, (g) => {
          if (g.soort === 'einde') {
            klaar();
            return;
          }
          ctx.emit({ kind: g.soort === 'fout' ? 'stderr' : 'stdout', text: g.tekst });
          if (g.soort === 'fout') for (const f of lezer.lees(g.tekst)) ctx.meldFout?.(f);
        });
        ctx.signal.addEventListener('abort', () => verbinding.stop(), { once: true });
        // De toetsen horen bij het spel, niet bij de editor.
        iframe?.focus();
      });
    },

    async stop() {
      verbinding.stop();
    },

    dispose() {
      verbinding.stop();
      window.clearInterval(hallo);
      window.removeEventListener('message', onMessage);
      iframe = null;
    },

    PreviewComponent,
  };
}
