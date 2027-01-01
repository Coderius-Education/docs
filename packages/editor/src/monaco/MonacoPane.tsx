import { useLettergrootte } from '@coderius/shared/components/EditorHulp/lettergrootte';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Editor, { type BeforeMount, type OnMount } from '@monaco-editor/react';
import type * as monacoNs from 'monaco-editor';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { configureMonacoLoader } from './loader';
import { defineCoderiusThemes, themeForColorMode } from './themes';

// Lees de kleurmodus van het `data-theme`-attribuut op <html> i.p.v. via
// useColorMode uit @docusaurus/theme-common. Dat vermijdt een import van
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

export interface MonacoPaneProps {
  value: string;
  onChange?: (value: string) => void;
  language?: string;
  // Bestandspad als model-identiteit: tabs die van pad wisselen behouden zo
  // hun eigen undo-historie (één Monaco-model per pad).
  path?: string;
  height?: number | string;
  readOnly?: boolean;
  options?: monacoNs.editor.IStandaloneEditorConstructionOptions;
  onMount?: OnMount;
  /**
   * De fout van de laatste run in dit bestand: de regel licht op en krijgt
   * een golflijn, met de fout als je eroverheen beweegt. Monaco schuift hem
   * mee als er regels bij komen.
   */
  fout?: { regel: number; tekst: string } | null;
}

/** De eigenaar van de golflijn, zodat hij de andere markeringen laat staan. */
const FOUT_EIGENAAR = 'coderius-fout';

/** De klasse van de rode regel; de opmaak staat globaal in styles.module.css. */
export const FOUT_REGEL_KLASSE = 'coderius-foutregel';

const BASE_OPTIONS: monacoNs.editor.IStandaloneEditorConstructionOptions = {
  minimap: { enabled: false },
  fontSize: 14,
  tabSize: 4,
  insertSpaces: true,
  scrollBeyondLastLine: false,
  automaticLayout: true,
  padding: { top: 8, bottom: 8 },
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
  // Suggestie-popups mogen buiten de editor-rand vallen (editors staan vaak
  // in een kleine container midden op een lespagina).
  fixedOverflowWidgets: true,
  renderLineHighlight: 'line',
  contextmenu: false,
  // Enter is een nieuwe regel, geen "neem de suggestie over". Na `from
  // fastapi import FastAPI` en Enter nam de editor het woord fastapi uit de
  // lijst over: er stond `import fastapi`, en de regel eronder kwam niet. Een
  // suggestie neem je over met Tab.
  acceptSuggestionOnEnter: 'off',
};

export default function MonacoPane({
  value,
  onChange,
  language,
  path,
  height = 260,
  readOnly = false,
  options,
  onMount,
  fout,
}: MonacoPaneProps): ReactNode {
  // Onder de baseUrl van de site (/web/monaco/vs), niet op de root van de vak-host.
  configureMonacoLoader(useBaseUrl('/monaco/vs'));
  const { colorMode } = useColorMode();
  // A− en A+ (EditorHulp): Monaco rekent zelf de hoogte van een regel uit.
  const { schaal } = useLettergrootte();

  const handleBeforeMount: BeforeMount = useCallback((monaco) => {
    defineCoderiusThemes(monaco);
  }, []);

  const editorRef = useRef<monacoNs.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monacoNs | null>(null);
  const [klaar, setKlaar] = useState(0);
  const handleMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor;
      monacoRef.current = monaco;
      setKlaar((n) => n + 1);
      onMount?.(editor, monaco);
    },
    [onMount],
  );

  // De fout op het model van dit bestand. Bij een ander bestand (een ander
  // model) of een nieuwe run gaat de vorige weg.
  const regel = fout?.regel;
  const tekst = fout?.tekst;
  // biome-ignore lint/correctness/useExhaustiveDependencies: klaar en path zeggen dat er een (ander) model is
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const geldig = regel && regel >= 1 && regel <= model.getLineCount() ? regel : null;
    monaco.editor.setModelMarkers(
      model,
      FOUT_EIGENAAR,
      geldig
        ? [
            {
              startLineNumber: geldig,
              endLineNumber: geldig,
              startColumn: model.getLineFirstNonWhitespaceColumn(geldig) || 1,
              endColumn: model.getLineMaxColumn(geldig),
              message: tekst ?? '',
              severity: monaco.MarkerSeverity.Error,
            },
          ]
        : [],
    );
    const regels = editor.createDecorationsCollection(
      geldig
        ? [
            {
              range: new monaco.Range(geldig, 1, geldig, 1),
              options: { isWholeLine: true, className: FOUT_REGEL_KLASSE },
            },
          ]
        : [],
    );
    return () => {
      regels.clear();
      if (!model.isDisposed()) monaco.editor.setModelMarkers(model, FOUT_EIGENAAR, []);
    };
  }, [regel, tekst, klaar, path]);

  const handleChange = useCallback(
    (next: string | undefined) => {
      onChange?.(next ?? '');
    },
    [onChange],
  );

  return (
    <Editor
      value={value}
      onChange={handleChange}
      language={language}
      path={path}
      height={height}
      theme={themeForColorMode(colorMode)}
      beforeMount={handleBeforeMount}
      onMount={handleMount}
      loading={<div style={{ padding: '1rem', fontSize: 14 }}>Editor laden…</div>}
      options={{ ...BASE_OPTIONS, fontSize: Math.round(14 * schaal), readOnly, ...options }}
    />
  );
}
