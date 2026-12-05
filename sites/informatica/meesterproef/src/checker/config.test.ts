import { validateCheckerConfig } from '@coderius/checker/validateConfig';
import { describe, expect, it } from 'vitest';
import { meesterproefConfig } from './config';

describe('Project bekijken', () => {
  it('heeft een geldige config', () => {
    expect(validateCheckerConfig(meesterproefConfig)).toEqual([]);
  });

  it('bewaart de beoordelingen onder de sleutel van deze site', () => {
    // De database met beoordelingen heet naar deze sleutel: een andere naam
    // en de bewaarde beoordelingen van een docent zijn onvindbaar.
    expect(meesterproefConfig.teacher.storageKey).toBe(
      'coderius:meesterproef:projectBekijken.docentUnlocked',
    );
  });

  it('herkent de voorbeelden van op avontuur', () => {
    const soort = meesterproefConfig.classify;
    expect([soort('robot.blend'), soort('main.cpp'), soort('Program.cs')]).toEqual([
      'model',
      'c',
      'cs',
    ]);
  });
});
