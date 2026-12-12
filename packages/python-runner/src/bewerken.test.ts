import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  backspace,
  dupliceerRegels,
  paarBij,
  regelEnKolom,
  typTeken,
  verplaatsRegels,
  wisselCommentaar,
} from './bewerken';

// De bewerkingen van de Python-editor die CodeMirror en Monaco al hadden. `|`
// is de cursor; een selectie staat tussen twee `|`.

/** Code met de cursor of selectie gemarkeerd met `|`, en terug. */
function met(tekst: string): { code: string; start: number; end: number } {
  const start = tekst.indexOf('|');
  const tweede = tekst.indexOf('|', start + 1);
  const code = tekst.replaceAll('|', '');
  return { code, start, end: tweede === -1 ? start : tweede - 1 };
}
function toon(b: { code: string; start: number; end: number } | null): string | null {
  if (!b) return null;
  const { code, start, end } = b;
  return start === end
    ? `${code.slice(0, start)}|${code.slice(start)}`
    : `${code.slice(0, start)}|${code.slice(start, end)}|${code.slice(end)}`;
}
const typ = (tekst: string, teken: string) => {
  const { code, start, end } = met(tekst);
  return toon(typTeken(code, start, end, teken));
};

describe('typTeken: haakjes en aanhalingstekens sluiten vanzelf', () => {
  it('een openend haakje krijgt zijn sluitende erbij', () => {
    expect(typ('print|', '(')).toBe('print(|)');
    expect(typ('x = |', '[')).toBe('x = [|]');
    expect(typ('d = |\nprint(d)', '{')).toBe('d = {|}\nprint(d)');
    expect(typ('f(|)', '(')).toBe('f((|))');
  });

  it('niet vóór een woord: dan komt dat woord tussen de haakjes', () => {
    expect(typ('print|naam', '(')).toBeNull();
  });

  it('een selectie komt ertussen', () => {
    expect(typ('x = |a + b|', '(')).toBe('x = (|a + b|)');
    expect(typ('print(|hallo|)', '"')).toBe('print("|hallo|")');
  });

  it('een sluitend teken dat er al staat, typt de leerling eroverheen', () => {
    expect(typ('print(|)', ')')).toBe('print()|');
    expect(typ('print("hoi|")', '"')).toBe('print("hoi"|)');
    expect(typ('print(|', ')')).toBeNull();
  });

  it('alleen over een sluitteken dat bij een paar hoort', () => {
    // Eén haakje te weinig: dan is het sluithaakje van de leerling nodig, en
    // typt hij het gewoon (null).
    expect(typ('print(len(x|)', ')')).toBeNull();
    expect(typ('print(len(x)|)', ')')).toBe('print(len(x))|');
    // Vóór een string staat zijn openende aanhalingsteken, geen sluitende.
    expect(typ('x = |"b"', '"')).toBeNull();
    expect(typ("print('b', |'c')", "'")).toBeNull();
  });

  it('wel na het voorvoegsel van een string, zoals een f-string', () => {
    expect(typ('print(f|)', '"')).toBe('print(f"|")');
    expect(typ('x = rb|', "'")).toBe("x = rb'|'");
    expect(typ('f|', '"')).toBe('f"|"');
    // Een woord dat op f eindigt, is geen voorvoegsel.
    expect(typ('elf|', '"')).toBeNull();
    // En over het sluitende typt hij gewoon heen.
    expect(typ('print(f"{x}|")', '"')).toBe('print(f"{x}"|)');
  });

  it('een aanhalingsteken sluit niet na een letter of voor een woord', () => {
    expect(typ('print(|)', '"')).toBe('print("|")');
    expect(typ("print('it|", "'")).toBeNull();
    expect(typ('|naam', '"')).toBeNull();
  });

  it('drie aanhalingstekens achter elkaar maken een docstring', () => {
    // " geeft "|", de tweede typt eroverheen, de derde komt er gewoon bij.
    expect(typ('|', '"')).toBe('"|"');
    expect(typ('"|"', '"')).toBe('""|');
    expect(typ('""|', '"')).toBeNull();
  });

  it('andere tekens laat hij met rust', () => {
    expect(typ('x|', 'a')).toBeNull();
    expect(typ('x|', ':')).toBeNull();
  });
});

describe('backspace', () => {
  const bs = (tekst: string) => {
    const { code, start, end } = met(tekst);
    return toon(backspace(code, start, end));
  };
  it('tussen een leeg paar haalt beide weg', () => {
    expect(bs('print(|)')).toBe('print|');
    expect(bs('x = "|"')).toBe('x = |');
  });
  it('anders gewoon', () => {
    expect(bs('print(x|)')).toBeNull();
    expect(bs('|')).toBeNull();
    expect(bs('pri|nt|')).toBeNull();
  });
});

describe('wisselCommentaar (Ctrl+/)', () => {
  const wissel = (tekst: string) => {
    const { code, start, end } = met(tekst);
    return toon(wisselCommentaar(code, start, end));
  };
  it('zet één regel uit en weer aan', () => {
    expect(wissel('print(|1)')).toBe('# print(|1)');
    expect(wissel('# print(|1)')).toBe('print(|1)');
    expect(wissel('#print(|1)')).toBe('print(|1)');
  });

  it('een blok op de inspringing van de minst ingesprongen regel, en lege regels blijven leeg', () => {
    const code = '|for i in range(3):\n    print(i)\n\n    x = i|';
    expect(wissel(code)).toBe('|# for i in range(3):\n#     print(i)\n\n#     x = i|');
    expect(wissel('def f():\n    |a = 1\n    b = 2|')).toBe('def f():\n    |# a = 1\n    # b = 2|');
  });

  it('staat er bij één regel nog geen #, dan gaat het blok aan', () => {
    expect(wissel('|# a\nb|')).toBe('|# # a\n# b|');
  });
});

describe('verplaatsRegels (Alt+pijl)', () => {
  const schuif = (tekst: string, r: -1 | 1) => {
    const { code, start, end } = met(tekst);
    return toon(verplaatsRegels(code, start, end, r));
  };
  it('een regel omhoog en omlaag, met de cursor mee', () => {
    expect(schuif('a\nb|b\nc', -1)).toBe('b|b\na\nc');
    expect(schuif('a\nb|b\nc', 1)).toBe('a\nc\nb|b');
  });
  it('een blok van twee regels', () => {
    expect(schuif('a\n|b\nc|\nd', 1)).toBe('a\nd\n|b\nc|');
  });
  it('bovenaan of onderaan gebeurt er niets', () => {
    expect(schuif('a|\nb', -1)).toBeNull();
    expect(schuif('a\nb|', 1)).toBeNull();
  });
});

describe('dupliceerRegels (Shift+Alt+pijl)', () => {
  const dup = (tekst: string, r: -1 | 1) => {
    const { code, start, end } = met(tekst);
    return toon(dupliceerRegels(code, start, end, r));
  };
  it('omlaag: de cursor gaat mee naar de kopie', () => {
    expect(dup('a\nb|b\nc', 1)).toBe('a\nbb\nb|b\nc');
  });
  it('omhoog: de cursor blijft op de bovenste', () => {
    expect(dup('a\nb|b\nc', -1)).toBe('a\nb|b\nbb\nc');
  });
});

describe('paarBij: het bijpassende haakje', () => {
  it('vóór en na de cursor, ook genest', () => {
    const code = 'print(len([1, 2]))';
    expect(paarBij(code, code.length)).toEqual([5, 17]);
    expect(paarBij(code, 6)).toEqual([5, 17]);
    // Na het tweede haakje: eerst het teken vóór de cursor, zoals VS Code.
    expect(paarBij(code, 10)).toEqual([9, 16]);
    expect(paarBij(code, 11)).toEqual([10, 15]);
  });
  it('een haakje in een string of commentaar telt niet', () => {
    const code = 'print("(" + x)  # )';
    expect(paarBij(code, 6)).toEqual([5, 13]);
    expect(paarBij(code, 8)).toBeNull();
  });
  it('zonder haakje of zonder paar: null', () => {
    expect(paarBij('print', 2)).toBeNull();
    expect(paarBij('print(', 6)).toBeNull();
  });
});

describe('regelEnKolom', () => {
  it('telt vanaf 0', () => {
    expect(regelEnKolom('ab\ncd', 4)).toEqual({ regel: 1, kolom: 1 });
    expect(regelEnKolom('ab', 0)).toEqual({ regel: 0, kolom: 0 });
  });
});

describe('de opmaak van de editor', () => {
  it('regelnummers, gekleurde laag en textarea rekenen met dezelfde --editor-schaal', () => {
    // Een van de drie zonder, en de cursor staat bij grotere letters naast de tekst.
    const css = readFileSync(
      new URL('./PythonPlayground/styles.module.css', import.meta.url),
      'utf8',
    );
    for (const klasse of ['.gutter', '.highlightPre', '.editorTextarea']) {
      const blok = css.split(`\n${klasse} {`)[1]?.split('}')[0] ?? '';
      expect(blok, klasse).toMatch(/font-size: calc\(0\.9rem \* var\(--editor-schaal, 1\)\)/);
    }
  });
});
