import type { Opname } from '@coderius/python-runner/PyodideProvider';
import { describe, expect, it } from 'vitest';
import { naStappen } from './naStappen';

// Na het sluiten van Stap voor stap stond er alleen "Klaar" in het uitvoervak,
// zonder de uitvoer van de opname: dat las als "het programma printte niets".

const opname = (extra: Partial<Opname>): Opname => ({
  stappen: [],
  uitvoer: 'a\nb\n',
  afgekapt: false,
  fout: null,
  ...extra,
});

describe('de uitvoer na Stap voor stap', () => {
  it('toont wat de opname printte', () => {
    expect(naStappen(opname({}))).toEqual({
      stdout: 'a\nb\n',
      errorMsg: '',
      statusMsg: 'Klaar',
      fout: null,
    });
  });

  it('toont de fout met zijn regel', () => {
    const r = naStappen(opname({ fout: { soort: 'NameError', bericht: "name 'x'", regel: 3 } }));
    expect(r.errorMsg).toBe("Fout op regel 3\nNameError: name 'x'");
    expect(r.statusMsg).toBe('Er ging iets mis');
  });

  // Voor de melding boven het veld: dezelfde regel en dezelfde fout.
  it('geeft de fout van Python door voor de melding boven het veld', () => {
    const r = naStappen(opname({ fout: { soort: 'IndexError', bericht: 'list index', regel: 4 } }));
    expect(r.fout).toEqual({ tekst: 'IndexError: list index', soort: 'IndexError', regel: 4 });
  });

  // `assert x == 3` en `raise ValueError` hebben geen bericht. Eerst stond er
  // dan "AssertionError: ", met een dubbele punt en niets erachter, terwijl
  // Voer uit bij dezelfde fout alleen de naam toont.
  it('een fout zonder bericht is alleen zijn naam', () => {
    const r = naStappen(opname({ fout: { soort: 'AssertionError', bericht: '', regel: 4 } }));
    expect(r.errorMsg).toBe('Fout op regel 4\nAssertionError');
    expect(r.fout).toEqual({ tekst: 'AssertionError', soort: 'AssertionError', regel: 4 });
  });

  it('een opname die zelf misliep of een programma dat zichzelf stopt, geeft geen melding', () => {
    expect(
      naStappen(opname({ fout: { soort: 'Fout', bericht: 'x', regel: null } })).fout,
    ).toBeNull();
    expect(
      naStappen(opname({ fout: { soort: 'SystemExit', bericht: '', regel: 2 } })).fout,
    ).toBeNull();
  });

  it('zegt dat een afgekapte opname niet af is', () => {
    expect(naStappen(opname({ afgekapt: true })).statusMsg).not.toBe('Klaar');
  });
});
