import type * as monacoNs from 'monaco-editor';

// Eigen thema's die aansluiten op de Infima-kleuren van de Docusaurus-sites
// (licht: wit met GitHub-achtige accenten, donker: #1b1b1d zoals
// --ifm-background-color in dark mode). Regelnummers, attributen, de doctype en
// commentaar zijn iets donkerder of lichter dan in `vs` en `vs-dark`: daar
// bleven ze onder 4,5:1 (themes.test.ts).
export function defineCoderiusThemes(monaco: typeof monacoNs): void {
  monaco.editor.defineTheme('coderius-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'attribute.name', foreground: 'd00000' },
      { token: 'metatag.content.html', foreground: 'd00000' },
      { token: 'metatag.html', foreground: '6a6a6a' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.lineHighlightBackground': '#f6f8fa',
      'editorLineNumber.foreground': '#6a717b',
      'editorGutter.background': '#ffffff',
    },
  });
  monaco.editor.defineTheme('coderius-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '74a660' },
      { token: 'metatag.html', foreground: '9a9a9a' },
    ],
    colors: {
      'editor.background': '#1b1b1d',
      'editor.lineHighlightBackground': '#26272b',
      'editorLineNumber.foreground': '#8b949e',
      'editorGutter.background': '#1b1b1d',
    },
  });
}

export function themeForColorMode(colorMode: 'light' | 'dark'): string {
  return colorMode === 'dark' ? 'coderius-dark' : 'coderius-light';
}
