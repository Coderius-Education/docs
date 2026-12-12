// De editor: een transparante textarea boven een Prism-gekleurde <pre>. Staat
// los van PythonPlayground omdat ook CodeExercise en de Stapper hem gebruiken —
// en met de Stapper erbij zou een import uit PythonPlayground een cirkel maken.
//
// De CSS blijft in PythonPlayground/styles.module.css: die classes horen bij
// elkaar (gutter, highlight-laag en textarea moeten exact dezelfde
// font-metrics houden) en staan daar met de uitleg waarom er !important bij moet.

import { useLettergrootte } from '@coderius/shared/components/EditorHulp/lettergrootte';
import { donker, licht } from '@coderius/shared/prism-thema';
import { Highlight } from 'prism-react-renderer';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '../PythonPlayground/styles.module.css';
import {
  backspace,
  dupliceerRegels,
  paarBij,
  regelEnKolom,
  typTeken,
  verplaatsRegels,
  wisselCommentaar,
} from '../bewerken';
import { type Bewerking, enterInvoegen, tabInvoegen, tabWeghalen, voerUit } from '../inspringen';

// Lees de kleurmodus rechtstreeks van het `data-theme`-attribuut op <html> i.p.v.
// via useColorMode uit @docusaurus/theme-common. Dat vermijdt een import van
// theme-common in dit gedeelde package: met pnpm krijgt het anders een eigen
// fysieke kopie van theme-common, wat in de sites een tweede React-context
// oplevert ("Hook ... outside Provider", ReactContextError tijdens SSG).
function useColorMode(): { colorMode: 'light' | 'dark' } {
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark'
      : 'light',
  );
  useEffect(() => {
    const read = () =>
      setColorMode(
        document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
      );
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);
  return { colorMode };
}

export function HighlightedEditor({
  code,
  onChange,
  onKeyDown,
  disabled,
  minHeight = 250,
  maxHeight,
  highlightLine,
  readOnly,
  ariaLabel,
  afbreken = true,
  placeholder = 'Schrijf hier je Python code...',
  fout,
}: {
  code: string;
  onChange: (value: string) => void;
  /** Eigen toetsen (Ctrl+Enter); gaat voor op Tab/Enter en kan die overnemen met preventDefault. */
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  disabled: boolean;
  minHeight?: number;
  /** Hoger wordt de editor niet; langere code schuift erin. */
  maxHeight?: number;
  /** 1-gebaseerd regelnummer om te markeren; gebruikt door de stapper. */
  highlightLine?: number;
  readOnly?: boolean;
  /** Naam van dit veld voor schermlezers, als er meerdere op een pagina staan. */
  ariaLabel?: string;
  /**
   * Breekt een lange regel af (standaard). Uit voor de stapper: daar wijst
   * het regelnummer de regel aan die draait, en een afgebroken regel liet de
   * nummers in de kantlijn achterlopen op de code (in de route machine
   * learning stond 9 naast `}`). Zonder afbreken schuift een lange regel.
   */
  afbreken?: boolean;
  /** Wat er in een leeg veld staat, tot er iets getypt is. */
  placeholder?: string;
  /**
   * De fout van de laatste run (FoutMelding): zijn regel licht rood op, tot
   * de leerling de code verandert. Dan klopt het nummer misschien niet meer;
   * de melding boven het veld blijft wel staan.
   */
  fout?: { regel: number | null } | null;
}) {
  const { colorMode } = useColorMode();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Waar de cursor staat, voor de regel met de cursor en het bijpassende
  // haakje. Alleen zolang het veld de focus heeft.
  const [cursor, setCursor] = useState<{ start: number; end: number } | null>(null);
  const leesCursor = useCallback(() => {
    const veld = textareaRef.current;
    if (veld && document.activeElement === veld) {
      setCursor({ start: veld.selectionStart, end: veld.selectionEnd });
    }
  }, []);
  // De code waarbij de fout hoort: is hij veranderd, dan geen rode regel.
  const [foutBij, setFoutBij] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: alleen een nieuwe fout legt de code vast
  useEffect(() => {
    setFoutBij(fout?.regel ? code : null);
  }, [fout]);
  const foutRegel = fout?.regel && foutBij === code ? fout.regel : undefined;

  // Tab springt in, Shift+Tab haalt de inspringing weg en Enter houdt de
  // inspringing vast (een niveau dieper na een dubbele punt). Een eigen
  // onKeyDown gaat voor en kan die toetsen overnemen met preventDefault.
  const losNaEsc = useRef(false);
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Esc en dan Tab gaat uit de editor, zoals in CodeMirror: anders zit wie
      // met het toetsenbord werkt erin vast, want Tab springt in.
      const naEsc = losNaEsc.current;
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
        losNaEsc.current = e.key === 'Escape';
      }
      if (naEsc && e.key === 'Tab') return;
      onKeyDown?.(e);
      if (e.defaultPrevented || readOnly || disabled || e.nativeEvent.isComposing) return;
      const target = e.currentTarget;
      const { selectionStart: van, selectionEnd: tot } = target;
      const mod = e.ctrlKey || e.metaKey;
      // Wat een editor als VS Code ook doet (bewerken.ts). Ctrl+/ ook als het
      // toetsenbord voor / een Shift nodig heeft (Shift+7).
      let extra: Bewerking | null = null;
      if (mod && !e.altKey && (e.key === '/' || e.code === 'Slash')) {
        extra = wisselCommentaar(code, van, tot);
      } else if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const richting = e.key === 'ArrowUp' ? -1 : 1;
        extra = e.shiftKey
          ? dupliceerRegels(code, van, tot, richting)
          : verplaatsRegels(code, van, tot, richting);
      } else if (!mod && !e.altKey && e.key === 'Backspace') {
        extra = backspace(code, van, tot);
      } else if (!mod && !e.altKey && e.key.length === 1) {
        extra = typTeken(code, van, tot, e.key);
      }
      if (extra) {
        e.preventDefault();
        voerUit(target, extra, onChange);
        setCursor({ start: extra.start, end: extra.end });
        return;
      }
      const isTab = e.key === 'Tab';
      const isEnter = e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (!isTab && !isEnter) return;
      e.preventDefault();
      const selectionStart = van;
      const selectionEnd = tot;
      const bewerking = isEnter
        ? enterInvoegen(code, selectionStart, selectionEnd)
        : e.shiftKey
          ? tabWeghalen(code, selectionStart, selectionEnd)
          : tabInvoegen(code, selectionStart, selectionEnd);
      if (bewerking.code === code) return;
      voerUit(target, bewerking, onChange);
    },
    [code, onChange, onKeyDown, readOnly, disabled],
  );
  const preRef = useRef<HTMLPreElement>(null);

  const gutterRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (textareaRef.current && preRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // Schuift de code in de editor (maxHeight), dan blijft de gemarkeerde regel
  // in beeld: de stapper bladert door een programma dat langer kan zijn dan
  // het vak. Buiten beeld gemarkeerd was de regel voor de leerling weg.
  // biome-ignore lint/correctness/useExhaustiveDependencies: alleen de regel en de hoogte tellen; handleScroll leest refs.
  useEffect(() => {
    const veld = textareaRef.current;
    if (!veld || !maxHeight || !highlightLine) return;
    const regel = Number.parseFloat(getComputedStyle(veld).lineHeight) || 21.6;
    const boven = 16 + (highlightLine - 1) * regel;
    if (boven < veld.scrollTop + regel) veld.scrollTop = Math.max(0, boven - 2 * regel);
    else if (boven + 2 * regel > veld.scrollTop + veld.clientHeight)
      veld.scrollTop = boven - veld.clientHeight + 3 * regel;
    handleScroll();
  }, [highlightLine, maxHeight]);

  const { schaal } = useLettergrootte();
  const lineCount = code.split('\n').length;
  // De regel met de cursor, en het haakje naast de cursor met zijn paar.
  const cursorRegel = cursor && !readOnly ? regelEnKolom(code, cursor.start).regel + 1 : undefined;
  const paar = cursor && cursor.start === cursor.end ? paarBij(code, cursor.start) : null;
  const haakjes = new Map<number, number[]>();
  for (const p of paar ?? []) {
    const { regel, kolom } = regelEnKolom(code, p);
    haakjes.set(regel, [...(haakjes.get(regel) ?? []), kolom]);
  }
  // Dezelfde kleuren als de codeblokken van de cursus (prism-thema.js).
  const theme = colorMode === 'dark' ? donker : licht;

  return (
    <div
      className={afbreken ? styles.editorWrapper : `${styles.editorWrapper} ${styles.nietAfbreken}`}
      // Met een maximum schuift de code in de editor zelf; de textarea neemt
      // de gutter en de gekleurde laag mee (zie de scroll-afhandeling).
      // De achtergrond van de code ook op het vak zelf: staat de editor naast
      // een hogere uitvoer (in een les-tabblad), dan loopt het vlak door tot
      // onderaan in plaats van halverwege op te houden.
      style={{
        minHeight,
        background: theme.plain.backgroundColor,
        // De keuze van A− en A+ (EditorHulp); de opmaak rekent ermee.
        ...({ '--editor-schaal': schaal } as React.CSSProperties),
        ...(maxHeight ? { maxHeight, overflow: 'hidden' } : {}),
      }}
    >
      <div ref={gutterRef} className={styles.gutter} aria-hidden="true">
        {Array.from({ length: lineCount }, (_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: index is de regelnummer-identiteit zelf.
            key={i}
            className={[
              styles.gutterLine,
              i + 1 === highlightLine && styles.gutterLineActief,
              i + 1 === foutRegel && styles.gutterLineFout,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {i + 1}
          </div>
        ))}
      </div>
      <Highlight theme={theme} code={code} language="python">
        {({ tokens, getLineProps, getTokenProps, style }) => (
          <pre
            ref={preRef}
            className={styles.highlightPre}
            style={
              maxHeight
                ? { ...style, minHeight, maxHeight, overflow: 'hidden' }
                : { ...style, minHeight }
            }
            aria-hidden="true"
          >
            {tokens.map((line, i) => {
              const lineProps = getLineProps({ line });
              // De eigen class erbij in plaats van eroverheen: getLineProps
              // levert zelf al `token-line`.
              const className = [
                lineProps.className,
                i + 1 === cursorRegel && styles.regelCursor,
                i + 1 === highlightLine && styles.regelActief,
                i + 1 === foutRegel && styles.regelFout,
              ]
                .filter(Boolean)
                .join(' ');
              const markeer = haakjes.get(i) ?? [];
              let kolom = 0;
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: index is de regelnummer-identiteit zelf.
                  key={i}
                  {...lineProps}
                  className={className}
                  data-fout-regel={i + 1 === foutRegel ? '' : undefined}
                  data-cursor-regel={i + 1 === cursorRegel ? '' : undefined}
                >
                  {line.map((token, key) => {
                    const props = getTokenProps({ token });
                    const begin = kolom;
                    kolom += token.content.length;
                    const hier = markeer.filter((k) => k >= begin && k < kolom);
                    if (hier.length === 0) {
                      // biome-ignore lint/suspicious/noArrayIndexKey: index is de token-positie in de regel.
                      return <span key={key} {...props} />;
                    }
                    // Het haakje in een eigen span, met dezelfde kleur: een
                    // rand eromheen verandert de breedte van de tekst niet.
                    return (
                      // biome-ignore lint/suspicious/noArrayIndexKey: index is de token-positie in de regel.
                      <span key={key} className={props.className} style={props.style}>
                        {splitsOp(
                          token.content,
                          hier.map((k) => k - begin),
                        )}
                      </span>
                    );
                  })}
                </div>
              );
            })}
            <br />
          </pre>
        )}
      </Highlight>
      <textarea
        ref={textareaRef}
        className={styles.editorTextarea}
        value={code}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onSelect={leesCursor}
        onFocus={leesCursor}
        onBlur={() => {
          setCursor(null);
          losNaEsc.current = false;
        }}
        onScroll={handleScroll}
        spellCheck={false}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        aria-label={ariaLabel}
        wrap={afbreken ? 'soft' : 'off'}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
      />
    </div>
  );
}

/** Tekst in stukken, met elk teken op een van de posities in een eigen span. */
function splitsOp(tekst: string, posities: number[]): React.ReactNode[] {
  const uit: React.ReactNode[] = [];
  let vorige = 0;
  for (const p of [...posities].sort((a, b) => a - b)) {
    if (p > vorige) uit.push(tekst.slice(vorige, p));
    uit.push(
      <span key={p} className={styles.haakjePaar} data-haakje-paar="">
        {tekst[p]}
      </span>,
    );
    vorige = p + 1;
  }
  if (vorige < tekst.length) uit.push(tekst.slice(vorige));
  return uit;
}
