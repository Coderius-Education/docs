import { useLettergrootte } from '@coderius/shared/components/EditorHulp/lettergrootte';
import BrowserOnly from '@docusaurus/BrowserOnly';
import { useEffect, useRef, useState } from 'react';
import styles from './CodeEditor.module.css';
import { foutRegelNu } from './foutregel';

/**
 * Safely detect color mode without depending on ColorModeProvider context.
 * Falls back to reading the `data-theme` attribute on <html>.
 */
function useColorModeSafe() {
  const [colorMode, setColorMode] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') || 'light';
    }
    return 'light';
  });

  useEffect(() => {
    const observer = new MutationObserver(() => {
      const theme = document.documentElement.getAttribute('data-theme') || 'light';
      setColorMode(theme);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return colorMode;
}

function CodeEditorInner({ value, onChange, readOnly = false, height = '300px', fout, onRun }) {
  const containerRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const viewRef = useRef(/** @type {import('./codemirror').EditorView | null} */ (null));
  const colorMode = useColorModeSafe();
  // Wat na het bouwen nog verandert, zonder de editor opnieuw te maken (de
  // undo-geschiedenis blijft): de regel van een fout.
  const cmRef = useRef(
    /** @type {Pick<typeof import('./codemirror'), 'EditorView' | 'Decoration'> | null} */ (null),
  );
  const foutVak = useRef(/** @type {import('./codemirror').Compartment | null} */ (null));
  // A− en A+ (EditorHulp): een thema in een eigen vak, zodat CodeMirror opnieuw meet.
  const letterVak = useRef(/** @type {import('./codemirror').Compartment | null} */ (null));
  const { schaal } = useLettergrootte();
  const schaalRef = useRef(schaal);
  schaalRef.current = schaal;
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  // De code en onChange van nu. CodeMirror laadt pas als de editor er staat:
  // koos de leerling in die tijd een voorbeeld, dan opende de editor met de
  // code van ervoor, en zette de eerste toets die weer terug.
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // De code waarbij de fout hoort. Een fout zonder regel, of geen fout: niets.
  const foutSleutel = fout ? `${fout.regel ?? ''}|${fout.tekst ?? ''}` : '';
  const [codeBijFout, setCodeBijFout] = useState(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: alleen een andere fout legt de code vast
  useEffect(() => {
    setCodeBijFout(foutSleutel ? value : null);
  }, [foutSleutel]);
  const foutRegel = foutRegelNu(fout, value, codeBijFout);

  // Maakt de hele CodeMirror opnieuw, dus alleen bij een ander thema of bij
  // alleen-lezen; andere code zet het effect verderop erin.
  useEffect(() => {
    let destroyed = false;

    async function init() {
      const {
        EditorView,
        keymap,
        lineNumbers,
        highlightActiveLine,
        highlightActiveLineGutter,
        EditorState,
        python,
        oneDarkTheme,
        REGELNUMMERS,
        defaultKeymap,
        history,
        historyKeymap,
        indentWithTab,
        indentOnInput,
        indentUnit,
        bracketMatching,
        syntaxHighlighting,
        kleuren,
        closeBrackets,
        closeBracketsKeymap,
        autocompletion,
        completionKeymap,
        highlightSelectionMatches,
        searchKeymap,
        Compartment,
        Decoration,
        Prec,
      } = await import('./codemirror');
      if (destroyed || !containerRef.current) return;

      cmRef.current = { EditorView, Decoration };
      const vakVoorFout = new Compartment();
      const vakVoorLetters = new Compartment();
      foutVak.current = vakVoorFout;
      letterVak.current = vakVoorLetters;

      // Clear any previous editor
      if (viewRef.current) {
        viewRef.current.destroy();
      }

      const extensions = [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        history(),
        indentOnInput(),
        // Vier spaties per niveau, zoals de lessen; CodeMirror springt anders
        // met twee in na Enter achter een dubbele punt.
        indentUnit.of('    '),
        bracketMatching(),
        closeBrackets(),
        // Aanvullen: de woorden van Python en de namen uit de eigen code.
        autocompletion(),
        highlightSelectionMatches(),
        python(),
        // Ctrl+Enter speelt, zoals in de Python-editor en de IDE; vóór de
        // standaardtoetsen, waar Ctrl+Enter een lege regel invoegt.
        Prec.high(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                if (!onRunRef.current) return false;
                onRunRef.current();
                return true;
              },
            },
          ]),
        ),
        keymap.of([
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.lineWrapping,
        vakVoorFout.of(foutExtensie(foutRegelRef.current)),
        vakVoorLetters.of(letterExtensie(schaalRef.current)),
      ];

      // De kleuren van de code: in licht en donker dezelfde soorten (codemirror.js).
      if (colorMode === 'dark') {
        extensions.push(
          EditorView.theme(REGELNUMMERS, { dark: true }),
          oneDarkTheme,
          syntaxHighlighting(kleuren.donker),
        );
      } else {
        extensions.push(syntaxHighlighting(kleuren.licht));
        extensions.push(
          EditorView.theme({
            '&': { backgroundColor: '#fafafa' },
            '.cm-gutters': { backgroundColor: '#f0f0f0', borderRight: '1px solid #ddd' },
            '.cm-activeLineGutter': { backgroundColor: '#e8e8e8' },
            '.cm-activeLine': { backgroundColor: '#f0f4ff' },
          }),
        );
      }

      if (readOnly) {
        extensions.push(EditorState.readOnly.of(true));
        extensions.push(EditorView.editable.of(false));
      }

      extensions.push(
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current?.(update.state.doc.toString());
        }),
      );

      const state = EditorState.create({
        doc: valueRef.current || '',
        extensions,
      });

      viewRef.current = new EditorView({
        state,
        parent: containerRef.current,
      });
    }

    init();

    return () => {
      destroyed = true;
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
      }
    };
  }, [colorMode, readOnly]); // Recreate on theme or readOnly change

  // De regel van de fout, ook voor de editor gebouwd is (foutExtensie leest
  // hem dan bij het bouwen).
  const foutRegelRef = useRef(foutRegel);
  foutRegelRef.current = foutRegel;
  function foutExtensie(regel) {
    const cm = cmRef.current;
    if (!cm || !regel) return [];
    return cm.EditorView.decorations.compute(['doc'], (state) => {
      if (regel < 1 || regel > state.doc.lines) return cm.Decoration.none;
      return cm.Decoration.set([
        cm.Decoration.line({ class: styles.foutRegel }).range(state.doc.line(regel).from),
      ]);
    });
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: foutExtensie leest refs
  useEffect(() => {
    if (!viewRef.current || !foutVak.current) return;
    viewRef.current.dispatch({ effects: foutVak.current.reconfigure(foutExtensie(foutRegel)) });
  }, [foutRegel]);

  function letterExtensie(factor) {
    const cm = cmRef.current;
    if (!cm || factor === 1) return [];
    return cm.EditorView.theme({ '&': { fontSize: `${factor}em` } });
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: letterExtensie leest refs
  useEffect(() => {
    if (!viewRef.current || !letterVak.current) return;
    viewRef.current.dispatch({ effects: letterVak.current.reconfigure(letterExtensie(schaal)) });
  }, [schaal]);

  // Update content when value prop changes externally
  useEffect(() => {
    if (viewRef.current && value !== undefined) {
      const currentContent = viewRef.current.state.doc.toString();
      if (currentContent !== value) {
        viewRef.current.dispatch({
          changes: {
            from: 0,
            to: currentContent.length,
            insert: value,
          },
        });
      }
    }
  }, [value]);

  return <div ref={containerRef} className={styles.editor} style={{ height }} />;
}

export default function CodeEditor(props) {
  return (
    <BrowserOnly fallback={<div className={styles.fallback}>Editor laden...</div>}>
      {() => <CodeEditorInner {...props} />}
    </BrowserOnly>
  );
}
