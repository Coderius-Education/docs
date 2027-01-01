// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRouteDidUpdate } from './codeOpElkePagina';

// Een pagina zonder tabbladen (de cheatsheet) past de letters van zijn code via
// deze clientmodule aan; een les met tabbladen doet het zelf.

const { pasCode } = vi.hoisted(() => ({ pasCode: vi.fn() }));
vi.mock('./pasCode', () => ({ pasCode }));

const beeld = () => new Promise((r) => requestAnimationFrame(() => r(null)));

afterEach(() => {
  document.body.innerHTML = '';
  pasCode.mockClear();
});

describe('code op een pagina zonder tabbladen', () => {
  it('past zich aan na een nieuwe pagina, een klik, een blok dat opengaat en een ander venster', async () => {
    document.body.innerHTML = '<details><pre>code</pre></details>';
    const blok = document.querySelector('details') as HTMLElement;
    for (const doe of [
      onRouteDidUpdate,
      () => blok.click(),
      () => blok.dispatchEvent(new Event('toggle')),
      () => window.dispatchEvent(new Event('resize')),
    ]) {
      pasCode.mockClear();
      doe();
      await beeld();
      expect(pasCode).toHaveBeenCalledWith(document);
    }
  });

  it('blijft van een les met tabbladen af', async () => {
    document.body.innerHTML = '<div data-les-tabs></div>';
    onRouteDidUpdate();
    await beeld();
    expect(pasCode).not.toHaveBeenCalled();
  });
});
