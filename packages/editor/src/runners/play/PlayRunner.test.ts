// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createPlayRunner } from './PlayRunner';

describe('de runner van play', () => {
  // Het paneel heette Voorbeeld, het woord voor een website; met een spel
  // erin leek het of de IDE een website wilde tonen.
  it('noemt zijn paneel Spel, niet Voorbeeld', () => {
    const runner = createPlayRunner();
    expect(runner.previewLabel).toBe('Spel');
    expect(runner.capabilities.preview).toBe(true);
    runner.dispose();
  });
});
