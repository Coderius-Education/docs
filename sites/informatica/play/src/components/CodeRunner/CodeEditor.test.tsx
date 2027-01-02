// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// De editor van play met de echte CodeMirror. Die laadt pas als de editor er
// staat; op een traag netwerk duurt dat een paar seconden. `laden` houdt dat
// laden hier tegen tot de test het vrijgeeft.
const poort = vi.hoisted(() => ({ laden: Promise.resolve() as Promise<void> }));
vi.mock('./codemirror', async (echt) => {
  await poort.laden;
  return echt();
});
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => React.ReactNode }) => children(),
}));

// jsdom rekent geen maten uit; CodeMirror vraagt ze wel.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

let geefVrij = () => {};
poort.laden = new Promise((r) => {
  geefVrij = r;
});
const { default: CodeEditor } = await import('./CodeEditor');

const inEditor = (bak: HTMLElement) =>
  Array.from(bak.querySelectorAll('.cm-line'), (r) => r.textContent).join('\n');
async function viewVan(bak: HTMLElement) {
  const { EditorView } = await import('./codemirror');
  const view = EditorView.findFromDOM(bak.querySelector('.cm-editor') as HTMLElement);
  if (!view) throw new Error('geen editor');
  return view;
}

afterEach(cleanup);

describe('de editor van play', () => {
  it('toont de code van nu, ook als die veranderde terwijl CodeMirror laadde', async () => {
    // Wie een voorbeeld koos voordat de editor er was, zag de oude code staan.
    // Uitvoeren draaide het voorbeeld, en de eerste toets zette de oude code
    // terug.
    const onChange = vi.fn();
    const { container, rerender } = render(<CodeEditor value="oud = 1" onChange={onChange} />);
    rerender(<CodeEditor value="nieuw = 2" onChange={onChange} />);
    await act(async () => geefVrij());
    await waitFor(() => expect(container.querySelector('.cm-editor')).not.toBeNull());
    expect(inEditor(container)).toBe('nieuw = 2');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('geeft door wat de leerling typt, ook als onChange een andere functie werd', async () => {
    const eerste = vi.fn();
    const tweede = vi.fn();
    const { container, rerender } = render(<CodeEditor value="a = 1" onChange={eerste} />);
    await waitFor(() => expect(container.querySelector('.cm-editor')).not.toBeNull());
    rerender(<CodeEditor value="a = 1" onChange={tweede} />);
    const view = await viewVan(container);
    act(() => view.dispatch({ changes: { from: 5, insert: '\nb = 2' } }));
    expect(tweede).toHaveBeenCalledWith('a = 1\nb = 2');
    expect(eerste).not.toHaveBeenCalled();
  });

  it('kleurt de regel van de fout, tot de code verandert', async () => {
    const fout = { regel: 2, tekst: 'NameError' };
    const teken = (value: string) => <CodeEditor value={value} onChange={() => {}} fout={fout} />;
    const { container, rerender } = render(teken('a = 1\nprint(x)'));
    await waitFor(() => expect(container.querySelector('[class*="foutRegel"]')).not.toBeNull());
    expect(container.querySelector('[class*="foutRegel"]')?.textContent).toBe('print(x)');
    rerender(teken('a = 1\nx = 2'));
    await waitFor(() => expect(container.querySelector('[class*="foutRegel"]')).toBeNull());
  });

  it('alleen-lezen laat niets typen', async () => {
    const { container } = render(<CodeEditor value="a = 1" onChange={() => {}} readOnly />);
    await waitFor(() => expect(container.querySelector('.cm-content')).not.toBeNull());
    expect(container.querySelector('.cm-content')?.getAttribute('contenteditable')).toBe('false');
  });
});
