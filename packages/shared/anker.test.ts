import { describe, expect, it } from 'vitest';
import { ankerVan } from './anker';

describe('ankerVan', () => {
  it('geeft het stuk na de #, ook met accenten', () => {
    expect(ankerVan('')).toBe('');
    expect(ankerVan('#pipe')).toBe('pipe');
    expect(ankerVan('#co%C3%B6rdinaten')).toBe('coördinaten');
  });

  it('valt niet om op een los procentteken', () => {
    expect(ankerVan('#50%')).toBe('50%');
  });
});
