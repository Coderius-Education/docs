import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  MAX_FILE_COUNT,
  MAX_TEXT_FILE_SIZE,
  MAX_VIDEO_FILE_SIZE,
  readUploadedFiles,
} from './readFiles';
import type { ReadOptions } from './readFiles';

// Een echt File-object met het pad dat de browser bij een mapupload meegeeft.
// webkitRelativePath is geen own property in Node, maar wel te definiëren.
function makeFile(relativePath: string, content: string | Uint8Array): File {
  const name = relativePath.split('/').pop() ?? relativePath;
  const file = new File([content as BlobPart], name);
  Object.defineProperty(file, 'webkitRelativePath', { value: relativePath });
  return file;
}

// Doet zich voor als een groot bestand zonder de bytes te bezitten. De
// arrayBuffer() gooit met opzet: zo bewijst een test dat de checker een bestand
// alleen telt en nooit inleest.
function fakeFile(relativePath: string, size: number): File {
  return {
    name: relativePath.split('/').pop(),
    webkitRelativePath: relativePath,
    size,
    arrayBuffer: () => {
      throw new Error(`arrayBuffer() had niet aangeroepen mogen worden voor ${relativePath}`);
    },
  } as unknown as File;
}

// Leesbaar bestand van een opgegeven grootte, met werkende bytes.
function bigTextFile(relativePath: string, size: number): File {
  return makeFile(relativePath, 'a'.repeat(size));
}

const webAchtig: ReadOptions = {
  classify: (path) => {
    const ext = path.slice(path.lastIndexOf('.')).toLowerCase();
    if (ext === '.html') return 'html';
    if (ext === '.css') return 'css';
    if (ext === '.js') return 'js';
    if (ext === '.png') return 'image';
    return 'other';
  },
  textKinds: ['html', 'css', 'js'],
  imageKinds: ['image'],
};

describe('readUploadedFiles — mappen die genegeerd worden', () => {
  it('laat node_modules, build, dist, .git en macOS-rommel buiten het project', async () => {
    const { files } = await readUploadedFiles(
      [
        makeFile('p/index.html', '<h1>Hoi</h1>'),
        makeFile('p/css/stijl.css', 'p { color: red; }'),
        makeFile('p/node_modules/left-pad/index.js', 'module.exports = 1;'),
        makeFile('p/build/bundle.js', 'var a = 1;'),
        makeFile('p/dist/out.js', 'var b = 2;'),
        makeFile('p/.git/config', '[core]'),
        makeFile('p/__MACOSX/._index.html', 'rommel'),
        makeFile('p/.DS_Store', 'rommel'),
        makeFile('p/.vscode/settings.json', '{}'),
      ],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['css/stijl.css', 'index.html']);
  });

  it('gooit een duidelijke fout als er na het filteren niets overblijft', async () => {
    await expect(
      readUploadedFiles([makeFile('p/node_modules/x.js', 'var a = 1;')], webAchtig),
    ).rejects.toThrow('Geen bruikbare bestanden gevonden');
  });
});

describe('readUploadedFiles — gemeenschappelijke hoofdmap', () => {
  it('strip de map waar het hele project in zit', async () => {
    const { files } = await readUploadedFiles(
      [
        makeFile('mijn-site/index.html', '<h1>Hoi</h1>'),
        makeFile('mijn-site/css/stijl.css', 'p{}'),
      ],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['css/stijl.css', 'index.html']);
  });

  it('strip alle gedeelde niveaus, niet alleen het bovenste', async () => {
    // Bevroren gedrag: de code strip élk gemeenschappelijk segment, terwijl het
    // commentaar erboven over "één gemeenschappelijke bovenliggende map" spreekt.
    // Voor een leerling die een submap zipt kan dat een pad-concept wegnemen.
    const { files } = await readUploadedFiles(
      [makeFile('a/b/index.html', '<h1>Hoi</h1>'), makeFile('a/b/stijl.css', 'p{}')],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['index.html', 'stijl.css']);
  });

  it('laat het pad met rust als er meerdere hoofdmappen zijn', async () => {
    const { files } = await readUploadedFiles(
      [makeFile('site-a/index.html', '<h1>A</h1>'), makeFile('site-b/index.html', '<h1>B</h1>')],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['site-a/index.html', 'site-b/index.html']);
  });

  it('strip nooit de bestandsnaam zelf bij één bestand', async () => {
    const { files } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>')],
      webAchtig,
    );

    expect(Object.keys(files)).toEqual(['p/index.html']);
  });
});

describe('readUploadedFiles — grenzen', () => {
  it('weigert een project met meer bestanden dan de limiet', async () => {
    const files = Array.from({ length: MAX_FILE_COUNT + 1 }, (_, i) =>
      fakeFile(`p/bestand-${i}.js`, 10),
    );

    await expect(readUploadedFiles(files, webAchtig)).rejects.toThrow(
      `meer dan de limiet van ${MAX_FILE_COUNT}`,
    );
  });

  it('slaat een te groot tekstbestand over zonder het in te lezen, en waarschuwt', async () => {
    const { files, warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), fakeFile('p/enorm.js', MAX_TEXT_FILE_SIZE + 1)],
      webAchtig,
    );

    expect(files['enorm.js'].tooLarge).toBe(true);
    expect(files['enorm.js'].content).toBeNull();
    expect(files['enorm.js'].sizeBytes).toBe(MAX_TEXT_FILE_SIZE + 1);
    expect(warnings.join(' ')).toContain('groter dan 2 MB');
  });

  it('slaat bestanden over zodra het leesbudget op is, met één waarschuwing', async () => {
    // Vijf bestanden van precies 2 MB vullen het leesbudget van 10 MB. Het zesde
    // past niet meer; dat is een fakeFile, zodat de test ook bewijst dat de
    // bytes daarvan nooit worden opgehaald.
    const gevuld = Array.from({ length: 5 }, (_, i) =>
      bigTextFile(`p/vol-${i}.js`, MAX_TEXT_FILE_SIZE),
    );
    const { files, warnings } = await readUploadedFiles(
      [...gevuld, fakeFile('p/vol-5.js', MAX_TEXT_FILE_SIZE)],
      webAchtig,
    );

    expect(files['vol-0.js'].content).not.toBeNull();
    expect(files['vol-4.js'].content).not.toBeNull();
    expect(files['vol-5.js'].content).toBeNull();
    expect(files['vol-5.js'].tooLarge).toBe(false);
    // De melding noemt wat er niet gelezen is, in plaats van "de belangrijkste
    // code is wel meegenomen" terwijl dat niet zo hoefde te zijn.
    expect(warnings.filter((w) => w.includes('te groot'))).toEqual([
      expect.stringContaining('vol-5.js'),
    ]);
  });
});

describe('readUploadedFiles — regressie op issue #28 (grote projecten geweigerd)', () => {
  it('accepteert een project met een enorm mediabestand en leest de code gewoon in', async () => {
    // De nakijker weigerde ooit echte projecten met "Dit project is samen 424 MB",
    // omdat de hele upload werd gewogen in plaats van alleen wat ingelezen wordt.
    // De mp4 hieronder gooit als iemand hem probeert te lezen.
    const { files, warnings } = await readUploadedFiles(
      [
        makeFile('p/index.html', '<h1>Mijn site</h1>'),
        makeFile('p/css/stijl.css', 'body { color: red; }'),
        fakeFile('p/assets/intro.mp4', 424 * 1024 * 1024),
        fakeFile('p/node_modules/zwaar/data.bin', 80 * 1024 * 1024),
      ],
      webAchtig,
    );

    expect(files['index.html'].content).toContain('Mijn site');
    expect(files['css/stijl.css'].content).toContain('color: red');
    expect(files['assets/intro.mp4'].content).toBeNull();
    expect(Object.keys(files)).not.toContain('node_modules/zwaar/data.bin');
    expect(warnings).toEqual([]);
  });
});

describe('readUploadedFiles — zip', () => {
  function maakZip(inhoud: Record<string, string>): File {
    const data = Object.fromEntries(
      Object.entries(inhoud).map(([p, c]) => [p, new TextEncoder().encode(c)]),
    );
    return makeFile('project.zip', zipSync(data));
  }

  it('pakt een zip uit als het het enige geüploade bestand is', async () => {
    const zip = maakZip({
      'site/index.html': '<h1>Uit een zip</h1>',
      'site/css/stijl.css': 'p { color: blue; }',
      'site/node_modules/x.js': 'var a = 1;',
    });
    const { files } = await readUploadedFiles([zip], webAchtig);

    expect(Object.keys(files).sort()).toEqual(['css/stijl.css', 'index.html']);
    expect(files['index.html'].content).toContain('Uit een zip');
  });

  it('weet of het losse bestanden waren of een map of zip', async () => {
    const los = await readUploadedFiles(
      [makeFile('main.html', '<h1>A</h1>'), makeFile('b.html', '<h1>B</h1>')],
      webAchtig,
    );
    expect(los.losseBestanden).toBe(true);
    // Een map met alles bovenin: na het afknippen van de map ziet het pad er
    // hetzelfde uit, maar het is geen losse upload.
    const map = await readUploadedFiles(
      [makeFile('p/main.html', '<h1>A</h1>'), makeFile('p/b.html', '<h1>B</h1>')],
      webAchtig,
    );
    expect(Object.keys(map.files).sort()).toEqual(['b.html', 'main.html']);
    expect(map.losseBestanden).toBe(false);
    const zip = await readUploadedFiles([maakZip({ 'a.html': '<h1>A</h1>' })], webAchtig);
    expect(zip.losseBestanden).toBe(false);
  });

  it('pakt een gekozen zip ook uit naast losse bestanden', async () => {
    // Robotica vraagt om code en foto's; een leerling die de zip en de foto's
    // samen koos, kreeg eerst "Geen leesbare codebestanden".
    const { files } = await readUploadedFiles(
      [maakZip({ 'a.html': '<h1>A</h1>' }), makeFile('los.html', '<h1>Los</h1>')],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['a.html', 'los.html']);
  });

  it('geeft twee gekozen zips elk een eigen map', async () => {
    const tweede = makeFile(
      'oud.zip',
      zipSync({ 'a.html': new TextEncoder().encode('<h1>Oud</h1>') }),
    );
    const { files } = await readUploadedFiles(
      [maakZip({ 'a.html': '<h1>A</h1>' }), tweede],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['oud/a.html', 'project/a.html']);
  });

  it('pakt een zip in een zip uit als die het enige is', async () => {
    const binnen = zipSync({
      'game/index.html': new TextEncoder().encode('<h1>Binnen</h1>'),
      'game/stijl.css': new TextEncoder().encode('p {}'),
    });
    const buiten = makeFile('inlevering.zip', zipSync({ 'project.zip': binnen }));
    const { files } = await readUploadedFiles([buiten], webAchtig);

    expect(Object.keys(files).sort()).toEqual(['index.html', 'stijl.css']);
    expect(files['index.html'].content).toContain('Binnen');
  });

  it('laat een zip in een projectmap dicht', async () => {
    // Een export of een back-up in het project zelf zou alles dubbel tellen.
    const binnen = zipSync({ 'a.html': new TextEncoder().encode('<h1>A</h1>') });
    const { files } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), makeFile('p/export.zip', binnen)],
      webAchtig,
    );

    expect(Object.keys(files).sort()).toEqual(['export.zip', 'index.html']);
  });

  it('zegt dat een rar of tar.gz niet open kan, in plaats van een leeg rapport', async () => {
    await expect(
      readUploadedFiles([makeFile('project.rar', new Uint8Array([1, 2, 3]))], webAchtig),
    ).rejects.toThrow('alleen een .zip');
    const { warnings } = await readUploadedFiles(
      [makeFile('index.html', '<h1>Hoi</h1>'), makeFile('oud.tar.gz', new Uint8Array([1]))],
      webAchtig,
    );
    expect(warnings).toEqual([expect.stringContaining('oud.tar.gz')]);
  });

  it('weegt bestanden in een zip op hun uitgepakte grootte, niet de gecomprimeerde', async () => {
    // Tekst comprimeert enorm: 6 MB JavaScript wordt zo'n 12 kB in de zip.
    // Wie de gecomprimeerde grootte weegt, laat dat bestand langs de limiet van
    // 2 MB glippen en leest het alsnog volledig in — precies de bescherming die
    // voor losse mappen wél geldt.
    const groot = 'const x = 1;\n'.repeat(500_000);
    const { files, warnings } = await readUploadedFiles(
      [maakZip({ 'p/index.html': '<h1>Hoi</h1>', 'p/enorm.js': groot })],
      webAchtig,
    );

    expect(files['enorm.js'].sizeBytes).toBe(groot.length);
    expect(files['enorm.js'].tooLarge).toBe(true);
    expect(files['enorm.js'].content).toBeNull();
    expect(warnings.join(' ')).toContain('groter dan 2 MB');
  });

  it('geeft een leesbare fout bij een kapotte zip', async () => {
    const rommel = makeFile('kapot.zip', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));

    await expect(readUploadedFiles([rommel], webAchtig)).rejects.toThrow(
      'kapot.zip kon niet worden geopend',
    );
  });
});

describe('readUploadedFiles — afbeeldingen', () => {
  it('leest een afbeelding in als data-URL wanneer de site dat vraagt', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const { files } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), makeFile('p/img/logo.png', png)],
      webAchtig,
    );

    expect(files['img/logo.png'].content).toMatch(/^data:image\/png;base64,/);
  });

  it('laat afbeeldingen ongelezen als de site geen imageKinds opgeeft', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const { files } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), makeFile('p/img/logo.png', png)],
      { ...webAchtig, imageKinds: undefined },
    );

    expect(files['img/logo.png'].content).toBeNull();
    expect(files['img/logo.png'].kind).toBe('image');
  });
});

describe('readUploadedFiles — wat niet van de leerling is', () => {
  it('slaat een venv over, ook als hij geen venv heet', async () => {
    // Met fastapi in env/ was het leesbudget op voordat main.py aan de beurt was.
    const { files } = await readUploadedFiles(
      [
        makeFile('p/main.py', 'print(1)'),
        makeFile('p/db.py', 'x = 1'),
        makeFile('p/env/pyvenv.cfg', 'home = /usr/bin'),
        makeFile('p/env/bin/activate', 'export X=1'),
        makeFile('p/env/lib/python3.12/site-packages/fastapi/app.py', 'def f(): pass'),
        makeFile('p/env2/Lib/site-packages/x.py', 'x = 1'),
      ],
      { ...webAchtig, textKinds: ['py'], classify: (p) => (p.endsWith('.py') ? 'py' : 'other') },
    );

    expect(Object.keys(files).sort()).toEqual(['db.py', 'main.py']);
  });

  it('leest de bovenste bestanden eerst, zodat eigen code in het budget valt', async () => {
    const diep = Array.from({ length: 5 }, (_, i) =>
      bigTextFile(`p/a-lib/x/y/vol-${i}.js`, MAX_TEXT_FILE_SIZE),
    );
    const { files } = await readUploadedFiles(
      [...diep, makeFile('p/script.js', 'let a = 1;')],
      webAchtig,
    );

    expect(files['script.js'].content).toBe('let a = 1;');
  });

  it("negeert een projectmap die build of venv heet niet, alleen zo'n map erin", async () => {
    for (const naam of ['build', 'venv', 'dist']) {
      const { files } = await readUploadedFiles(
        [makeFile(`${naam}/index.html`, '<h1>Hoi</h1>'), makeFile(`${naam}/dist/x.js`, '1')],
        webAchtig,
      );
      expect(Object.keys(files)).toEqual(['index.html']);
    }
  });

  it('telt een reservekopie niet mee, en zegt dat', async () => {
    const { files, warnings } = await readUploadedFiles(
      [
        makeFile('Godot/mijn-game/index.html', '<h1>Hoi</h1>'),
        makeFile('Godot/mijn-game - kopie/index.html', '<h1>Hoi</h1>'),
        makeFile('Godot/Kopie van site/index.html', '<h1>Hoi</h1>'),
        makeFile('Godot/backup/index.html', '<h1>Hoi</h1>'),
      ],
      webAchtig,
    );

    expect(Object.keys(files)).toEqual(['mijn-game/index.html']);
    expect(warnings).toEqual([expect.stringContaining('mijn-game - kopie')]);
    expect(warnings[0]).toContain('Kopie van site');
  });
});

describe("readUploadedFiles — tekst en foto's", () => {
  it('leest UTF-16 uit Kladblok, met en zonder BOM', async () => {
    const tekst = '<h1>Hoi</h1>';
    const utf16 = (bom: boolean) => {
      const bytes = new Uint8Array((bom ? 2 : 0) + tekst.length * 2);
      if (bom) bytes.set([0xff, 0xfe]);
      for (let i = 0; i < tekst.length; i++) bytes[(bom ? 2 : 0) + i * 2] = tekst.charCodeAt(i);
      return bytes;
    };
    for (const bom of [true, false]) {
      const { files } = await readUploadedFiles([makeFile('index.html', utf16(bom))], webAchtig);
      expect(files['index.html'].content).toBe(tekst);
    }
  });

  it('noemt een foto die te groot is, in plaats van hem stil weg te laten', async () => {
    const { files, warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), fakeFile('p/IMG_0001.png', 6 * 1024 * 1024)],
      webAchtig,
    );

    expect(files['IMG_0001.png'].content).toBeNull();
    expect(files['IMG_0001.png'].tooLarge).toBe(true);
    expect(warnings).toEqual([expect.stringContaining('IMG_0001.png')]);
  });

  it('zegt dat een HEIC-foto niet te tonen is', async () => {
    const { warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), makeFile('p/IMG_0002.HEIC', 'x')],
      webAchtig,
    );

    expect(warnings).toEqual([expect.stringContaining('IMG_0002.HEIC')]);
  });

  it('geeft een Nederlandse melding als de browser een bestand niet kan lezen', async () => {
    const wolk = {
      name: 'main.py',
      webkitRelativePath: 'p/main.html',
      size: 10,
      arrayBuffer: () => Promise.reject(new DOMException('read failed', 'NotReadableError')),
    } as unknown as File;

    await expect(
      readUploadedFiles([makeFile('p/index.html', '<h1>Hoi</h1>'), wolk], webAchtig),
    ).rejects.toThrow('OneDrive');
  });
});

// De review van de upload tool van fullstack (november 2026).
describe('readUploadedFiles — wat een docent en een leerling moeten weten', () => {
  const pyAchtig: ReadOptions = {
    classify: (path) => (path.endsWith('.py') ? 'py' : path.endsWith('.html') ? 'html' : 'other'),
    textKinds: ['py', 'html'],
  };

  it('noemt een te groot bestand bij naam', async () => {
    // Eerst stond er alleen "1 bestand(en) waren groter dan 2 MB": was dat
    // main.py zelf, dan zocht de docent waar het aan lag.
    const { warnings } = await readUploadedFiles(
      [
        makeFile('p/index.html', '<h1>Hoi</h1>'),
        fakeFile('p/data/enorm.js', MAX_TEXT_FILE_SIZE + 1),
      ],
      webAchtig,
    );
    expect(warnings.join(' ')).toContain('data/enorm.js');
  });

  it('zegt dat een upload met alleen een venv geen eigen bestanden heeft', async () => {
    await expect(
      readUploadedFiles(
        [makeFile('p/.venv/pyvenv.cfg', 'home = x'), makeFile('p/.venv/lib/a.py', 'x = 1')],
        pyAchtig,
      ),
    ).rejects.toThrow(/alleen een virtual environment.*\.venv/);
  });

  it('noemt de venv en de reservekopie samen', async () => {
    await expect(
      readUploadedFiles(
        [makeFile('p/.venv/pyvenv.cfg', 'home = x'), makeFile('p - kopie/main.py', 'x = 1')],
        pyAchtig,
      ),
    ).rejects.toThrow(
      /alleen een virtual environment \(p\/\.venv\) en een reservekopie \(p - kopie\) in, en die tellen/,
    );
  });

  it('waarschuwt ook bij twee Godot-projecten in één upload', async () => {
    const { warnings } = await readUploadedFiles(
      [
        makeFile('cursus/h5/project.godot', 'x'),
        makeFile('cursus/h5/speler.gd', 'x'),
        makeFile('cursus/h8/project.godot', 'y'),
        makeFile('cursus/h8/speler.gd', 'y'),
      ],
      pyAchtig,
    );
    expect(warnings.join(' ')).toMatch(/2 keer project\.godot: h5\/project\.godot en h8/);
  });

  it('zegt dat er alleen de map .godot in stond', async () => {
    await expect(
      readUploadedFiles(
        [makeFile('spel/.godot/uid_cache.bin', 'x'), makeFile('spel/.godot/editor/a.cfg', 'y')],
        pyAchtig,
      ),
    ).rejects.toThrow(/de map \.godot, die Godot zelf maakt/);
  });

  it('waarschuwt bij twee projecten in één upload', async () => {
    const { warnings } = await readUploadedFiles(
      [makeFile('cursus/les3/main.py', 'x = 1'), makeFile('cursus/eindproject/main.py', 'y = 2')],
      pyAchtig,
    );
    expect(warnings.join(' ')).toMatch(/2 keer main\.py.*eindproject\/main\.py.*les3\/main\.py/);
    // Eén project met een main.py geeft geen waarschuwing.
    const een = await readUploadedFiles([makeFile('p/main.py', 'x = 1')], pyAchtig);
    expect(een.warnings).toEqual([]);
  });
});

// De review van de upload tool van robotica (november 2026).
describe("readUploadedFiles — foto's van een telefoon", () => {
  const foto = (pad: string, mb: number) => makeFile(pad, new Uint8Array(mb * 1024 * 1024));
  const metVerkleiner = (kan: boolean, grootte = 300 * 1024): ReadOptions => ({
    ...webAchtig,
    verkleiner: {
      kan,
      verklein: async () => (kan ? { dataUrl: 'data:image/jpeg;base64,klein', grootte } : null),
    },
  });

  it('verkleint een foto van 12 MB in plaats van hem te weigeren', async () => {
    // Een telefoon maakt foto's van 5 tot 12 MB; eerst viel elke foto boven
    // 5 MB af, en dat zijn juist de foto's waarop de docent het frame ziet.
    const { files, warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), foto('p/IMG_0001.png', 12)],
      metVerkleiner(true),
    );
    expect(files['IMG_0001.png'].content).toBe('data:image/jpeg;base64,klein');
    expect(files['IMG_0001.png'].tooLarge).toBe(false);
    expect(warnings).toEqual([]);
  });

  it("telt de verkleinde grootte voor het budget, en zegt bij te veel foto's dat het om foto's gaat", async () => {
    const tien = Array.from({ length: 10 }, (_, i) => foto(`p/IMG_${i}.png`, 4));
    const verkleind = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), ...tien],
      metVerkleiner(true),
    );
    expect(verkleind.warnings).toEqual([]);

    // Zonder verkleinen past het budget van 25 MB niet: dan geen advies over
    // mappen van een ander, maar over het aantal foto's.
    const { warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), ...tien],
      metVerkleiner(false),
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("te veel foto's");
    expect(warnings[0]).not.toContain('mappen');
  });

  it('weigert een foto boven 5 MB nog als hij niet te verkleinen is', async () => {
    const { files, warnings } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), foto('p/IMG_0001.png', 6)],
      { ...webAchtig, verkleiner: { kan: true, verklein: async () => null } },
    );
    expect(files['IMG_0001.png'].tooLarge).toBe(true);
    expect(warnings).toEqual([expect.stringContaining('IMG_0001.png')]);
    // De grens van een foto die niet te verkleinen is, niet die van 40 MB.
    expect(warnings[0]).toContain('groter dan 5 MB en niet te verkleinen');
  });

  it('laat een kleine foto zoals hij is', async () => {
    let verkleind = 0;
    const { files } = await readUploadedFiles(
      [makeFile('p/index.html', '<h1>Hoi</h1>'), makeFile('p/scherm.png', 'png')],
      {
        ...webAchtig,
        verkleiner: {
          kan: true,
          verklein: async () => {
            verkleind++;
            return null;
          },
        },
      },
    );
    expect(verkleind).toBe(0);
    expect(files['scherm.png'].content).toMatch(/^data:image\/png;base64,/);
  });
});

describe('readUploadedFiles — video van de game (issue 239)', () => {
  const metVideo: ReadOptions = {
    classify: (path) => {
      if (path.endsWith('.gd')) return 'gd';
      if (/\.(?:mp4|mov|webm)$/i.test(path)) return 'video';
      return 'other';
    },
    textKinds: ['gd'],
    videoKinds: ['video'],
  };
  // Kleine grenzen: met de echte (60 en 120 MB) bouwde een test een zip van
  // 180 MB, en dat was op een drukke runner te traag.
  const klein: ReadOptions = { ...metVideo, grenzen: { videoBestand: 600, videoTotaal: 1200 } };

  const bytes = async (b?: Blob) => (b ? Array.from(new Uint8Array(await b.arrayBuffer())) : null);

  it('neemt een video mee als Blob, een .mov als mp4 zodat Chrome hem afspeelt', async () => {
    const { files, warnings } = await readUploadedFiles(
      [
        makeFile('game/speler.gd', 'extends Node'),
        makeFile('game/opname.mp4', new Uint8Array([1, 2, 3])),
        makeFile('game/Schermopname.mov', new Uint8Array([4])),
      ],
      metVideo,
    );
    expect(warnings).toEqual([]);
    // Geen data-URL: die was een derde groter in de opslag van de docent.
    expect(files['opname.mp4'].content).toBeNull();
    expect(files['opname.mp4'].blob?.type).toBe('video/mp4');
    expect(await bytes(files['opname.mp4'].blob)).toEqual([1, 2, 3]);
    expect(files['Schermopname.mov'].blob?.type).toBe('video/mp4');
  });

  it('leest een gekozen video niet in: de Blob verwijst naar het bestand', async () => {
    const video = makeFile('game/opname.mp4', new Uint8Array([1, 2, 3]));
    Object.defineProperty(video, 'arrayBuffer', {
      value: () => {
        throw new Error('de video had niet ingelezen mogen worden');
      },
    });
    const { files } = await readUploadedFiles(
      [makeFile('game/speler.gd', 'extends Node'), video],
      metVideo,
    );
    expect(files['opname.mp4'].blob?.size).toBe(3);
  });

  it('pakt een video uit een zip uit, naast een losse video', async () => {
    const zip = zipSync({
      'game/speler.gd': new TextEncoder().encode('extends Node'),
      'game/demo.webm': new Uint8Array([9, 9]),
    });
    const { files } = await readUploadedFiles(
      [makeFile('project.zip', zip), makeFile('los.mp4', new Uint8Array([1]))],
      metVideo,
    );
    expect(files['game/demo.webm'].blob?.type).toBe('video/webm');
    expect(await bytes(files['game/demo.webm'].blob)).toEqual([9, 9]);
    expect(await bytes(files['los.mp4'].blob)).toEqual([1]);
  });

  it('pakt uit een zip niet meer video uit dan er gelezen wordt, en zegt welke viel', async () => {
    const helft = 590;
    const zip = zipSync(
      {
        'game/speler.gd': new TextEncoder().encode('extends Node'),
        'game/a.mp4': new Uint8Array(helft),
        'game/b.mp4': new Uint8Array(helft),
        'game/c.mp4': new Uint8Array(helft),
      },
      { level: 0 },
    );
    const { files, warnings } = await readUploadedFiles([makeFile('p.zip', zip)], klein);
    expect(files['a.mp4'].blob).toBeDefined();
    expect(files['b.mp4'].blob).toBeDefined();
    expect(files['c.mp4'].blob).toBeUndefined();
    expect(warnings.join(' ')).toContain('c.mp4');
  });

  it('noemt een te grote video zonder hem in te lezen', async () => {
    const { files, warnings } = await readUploadedFiles(
      [
        makeFile('game/speler.gd', 'extends Node'),
        fakeFile('game/lang.mp4', MAX_VIDEO_FILE_SIZE + 1),
      ],
      metVideo,
    );
    expect(files['lang.mp4'].blob).toBeUndefined();
    expect(files['lang.mp4'].tooLarge).toBe(true);
    expect(warnings.join(' ')).toContain('lang.mp4');
    expect(warnings.join(' ')).toContain('kortere video');
  });

  it("zegt het als de video's samen te groot zijn", async () => {
    const helft = 590;
    const groot = (pad: string) => makeFile(pad, new Uint8Array(helft));
    const { files, warnings } = await readUploadedFiles(
      [groot('game/a.mp4'), groot('game/b.mp4'), groot('game/c.mp4')],
      klein,
    );
    expect(files['a.mp4'].blob).toBeDefined();
    expect(files['b.mp4'].blob).toBeDefined();
    expect(files['c.mp4'].blob).toBeUndefined();
    expect(warnings.join(' ')).toContain('Eén korte video is genoeg');
  });

  it('zegt wat er met een .mkv en een .avi moet, elk met zijn eigen reden', async () => {
    const { warnings } = await readUploadedFiles(
      [
        makeFile('game/speler.gd', 'extends Node'),
        makeFile('game/opname.mkv', 'x'),
        // De Movie Maker van Godot: daar hoort geen advies voor OBS bij.
        makeFile('game/movie.avi', 'x'),
      ],
      metVideo,
    );
    const mkv = warnings.find((w) => w.includes('opname.mkv')) ?? '';
    const avi = warnings.find((w) => w.includes('movie.avi')) ?? '';
    expect(mkv).toContain('niet elke browser speelt een .mkv af');
    expect(mkv).toContain('Opnames remuxen');
    expect(avi).toContain('Neem hem opnieuw op als MP4');
    expect(avi).not.toContain('OBS');
  });

  it('geeft het advies alleen bij een video die als opname zou tellen', async () => {
    // Zoals play: een video in de map screenshots is een opname, een video in
    // assets is van het spel. Een .avi van het spel kreeg eerst "neem hem
    // opnieuw op als MP4".
    const playAchtig: ReadOptions = {
      classify: (path) =>
        path.endsWith('.py')
          ? 'py'
          : /\.mp4$/.test(path)
            ? /(?:^|\/)screenshots\//.test(path)
              ? 'opname'
              : 'video'
            : /\.png$/.test(path)
              ? /(?:^|\/)screenshots\//.test(path)
                ? 'schermafbeelding'
                : 'image'
              : 'other',
      textKinds: ['py'],
      imageKinds: ['schermafbeelding'],
      videoKinds: ['opname'],
    };
    const { warnings } = await readUploadedFiles(
      [
        makeFile('spel/main.py', 'import play'),
        makeFile('spel/assets/intro.avi', 'x'),
        makeFile('spel/assets/sprite.heic', 'x'),
        makeFile('spel/screenshots/level.avi', 'x'),
        makeFile('spel/screenshots/menu.heic', 'x'),
      ],
      playAchtig,
    );
    const alles = warnings.join(' ');
    expect(alles).toContain('screenshots/level.avi');
    expect(alles).toContain('screenshots/menu.heic');
    expect(alles).not.toContain('intro.avi');
    expect(alles).not.toContain('sprite.heic');
  });

  it('meldt een video die niet te lezen is (OneDrive) meteen, zoals een foto', async () => {
    const video = makeFile('game/opname.mp4', new Uint8Array([1, 2, 3]));
    Object.defineProperty(video, 'slice', {
      value: () => ({
        slice: () => ({
          arrayBuffer: () => Promise.reject(new DOMException('weg', 'NotReadableError')),
        }),
      }),
    });
    await expect(
      readUploadedFiles([makeFile('game/speler.gd', 'extends Node'), video], metVideo),
    ).rejects.toThrow('OneDrive');
  });

  it('laat een video in een reservekopie de echte niet verdringen', async () => {
    const helft = 610;
    const zip = zipSync(
      {
        'MijnGame - kopie/a.mp4': new Uint8Array(helft),
        'MijnGame - kopie/b.mp4': new Uint8Array(helft),
        'MijnGame/speler.gd': new TextEncoder().encode('extends Node'),
        'MijnGame/screenshots/echt.mp4': new Uint8Array([5]),
      },
      { level: 0 },
    );
    const { files, warnings } = await readUploadedFiles([makeFile('p.zip', zip)], klein);
    expect(await bytes(files['MijnGame/screenshots/echt.mp4'].blob)).toEqual([5]);
    expect(warnings.join(' ')).not.toContain('samen groter');
  });

  it('laat bij een map en een zip dezelfde video vallen: de ondiepste gaan voor', async () => {
    const helft = 590;
    const inhoud = {
      'game/speler.gd': 'extends Node',
      'game/diep/z.mp4': new Uint8Array(helft),
      'game/a.mp4': new Uint8Array(helft),
      'game/b.mp4': new Uint8Array(helft),
    };
    const alsMap = await readUploadedFiles(
      Object.entries(inhoud).map(([pad, c]) => makeFile(pad, c)),
      klein,
    );
    const alsZip = await readUploadedFiles(
      [
        makeFile(
          'game.zip',
          zipSync(
            Object.fromEntries(
              Object.entries(inhoud).map(([pad, c]) => [
                pad,
                typeof c === 'string' ? new TextEncoder().encode(c) : c,
              ]),
            ),
            { level: 0 },
          ),
        ),
      ],
      klein,
    );
    for (const { files } of [alsMap, alsZip]) {
      expect(files['a.mp4'].blob).toBeDefined();
      expect(files['b.mp4'].blob).toBeDefined();
      expect(files['diep/z.mp4'].blob).toBeUndefined();
    }
  });

  it('leest geen video in als de site dat niet vraagt', async () => {
    const { files, warnings } = await readUploadedFiles(
      [
        makeFile('game/speler.gd', 'extends Node'),
        makeFile('game/opname.mkv', 'x'),
        makeFile('game/a.mp4', 'x'),
      ],
      { ...metVideo, videoKinds: undefined },
    );
    expect(files['a.mp4'].blob).toBeUndefined();
    expect(warnings).toEqual([]);
  });
});

describe('readUploadedFiles — video bij de docent (review van PR #244)', () => {
  const metVideo: ReadOptions = {
    classify: (path) =>
      path.startsWith('addons/')
        ? 'addon'
        : path.endsWith('.gd')
          ? 'gd'
          : /\.mp4$/.test(path)
            ? 'video'
            : 'other',
    textKinds: ['gd'],
    videoKinds: ['video'],
  };

  it('leest een video bij de docent meteen in, zodat het bewaren niet van de schijf afhangt', async () => {
    const video = makeFile('game/opname.mp4', new Uint8Array([1, 2, 3]));
    const delen: Blob[] = [];
    const echteSlice = video.slice.bind(video);
    Object.defineProperty(video, 'slice', {
      value: (...args: Parameters<File['slice']>) => {
        const deel = echteSlice(...args);
        delen.push(deel);
        return deel;
      },
    });
    const lees = (opts: ReadOptions) =>
      readUploadedFiles([makeFile('game/speler.gd', 'extends Node'), video], opts);
    // De leerling: een verwijzing naar het bestand (een stuk van de File).
    const leerling = (await lees(metVideo)).files['opname.mp4'].blob;
    expect(delen).toContain(leerling);
    // De docent: een eigen Blob in het geheugen, met dezelfde bytes.
    const docent = (await lees({ ...metVideo, videoInGeheugen: true })).files['opname.mp4'].blob;
    expect(delen).not.toContain(docent);
    expect(Array.from(new Uint8Array(await (docent as Blob).arrayBuffer()))).toEqual([1, 2, 3]);
  });

  it('geeft geen advies over een video in een addon: die is niet van de leerling', async () => {
    const { warnings } = await readUploadedFiles(
      [makeFile('game/speler.gd', 'extends Node'), makeFile('game/addons/x/demo.avi', 'x')],
      { ...metVideo, isBibliotheek: (pad) => pad.startsWith('addons/') },
    );
    expect(warnings.join(' ')).not.toContain('demo.avi');
  });
});
