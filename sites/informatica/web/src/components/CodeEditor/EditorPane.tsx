import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { Decoration, EditorView } from '@codemirror/view';
import { useLettergrootte } from '@coderius/shared/components/EditorHulp/lettergrootte';
import { vscodeDarkInit } from '@uiw/codemirror-theme-vscode';
import CodeMirror, { Prec, keymap } from '@uiw/react-codemirror';
import { useMemo, useRef } from 'react';
import styles from './CodeEditor.module.css';

const langExtension = {
  html: html(),
  css: css(),
  javascript: javascript(),
} as const;

/** Het donkere thema van VS Code. De regelnummers zijn iets lichter, en de
 *  regel met de cursor iets minder licht: nummers en commentaar haalden daar
 *  4,4:1 en 4,2:1. */
const THEMA = vscodeDarkInit({
  settings: { gutterForeground: '#9a9a9a', lineHighlight: '#ffffff08' },
});

interface EditorPaneProps {
  language: 'html' | 'css' | 'javascript';
  value: string;
  onChange: (value: string) => void;
  height: string;
  /** Meegroeien met de code: de editor eindigt waar de code eindigt en
   *  gebruikt `height` als maximum (daarna scrollt hij intern). */
  autoHeight?: boolean;
  /** De regel van een fout (vanaf 1): hij licht op, zoals in de Python-editor. */
  foutRegel?: number;
  /** Ctrl+Enter: Run, in een veld met een Run-knop. */
  onRun?: () => void;
}

/** Een klasse op één regel, die de regel houdt zolang hij bestaat. */
function regelKlasse(regel: number, klasse: string) {
  return EditorView.decorations.compute(['doc'], (state) => {
    if (regel < 1 || regel > state.doc.lines) return Decoration.none;
    return Decoration.set([Decoration.line({ class: klasse }).range(state.doc.line(regel).from)]);
  });
}

export function EditorPane({
  language,
  value,
  onChange,
  height,
  autoHeight,
  foutRegel,
  onRun,
}: EditorPaneProps) {
  // De nieuwste Run, zonder de extensies opnieuw te maken bij elke render.
  const runRef = useRef(onRun);
  runRef.current = onRun;
  const heeftRun = !!onRun;
  const { schaal } = useLettergrootte();
  const extensions = useMemo(
    () => [
      langExtension[language],
      EditorView.lineWrapping,
      // A− en A+ (EditorHulp): een thema, zodat CodeMirror opnieuw meet.
      ...(schaal !== 1 ? [EditorView.theme({ '&': { fontSize: `${schaal}em` } })] : []),
      ...(foutRegel ? [regelKlasse(foutRegel, styles.foutRegel)] : []),
      // Vóór de standaardtoetsen: daar voegt Ctrl+Enter een lege regel in.
      ...(heeftRun
        ? [
            Prec.high(
              keymap.of([
                {
                  key: 'Mod-Enter',
                  run: () => {
                    runRef.current?.();
                    return true;
                  },
                },
              ]),
            ),
          ]
        : []),
    ],
    [language, foutRegel, heeftRun, schaal],
  );
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme={THEMA}
      height={autoHeight ? 'auto' : height}
      minHeight={autoHeight ? '120px' : undefined}
      maxHeight={autoHeight ? height : undefined}
      className={autoHeight ? styles.codeMirrorAuto : styles.codeMirrorWrapper}
      basicSetup={{
        lineNumbers: true,
        foldGutter: false,
        autocompletion: true,
        bracketMatching: true,
        closeBrackets: true,
        indentOnInput: true,
      }}
    />
  );
}
