import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Zippable, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MAX_ZIP_BESTANDEN, ZipFout, naamUitBestand, projectUitZip, raadProject } from './uitZip';
import { type ZipProject, projectNaarZip } from './zip';

const RUNNERS = ['python', 'play', 'fastapi', 'web', 'micropython'];
const open = (zip: Uint8Array, naam = 'project.zip') => projectUitZip(zip, naam, RUNNERS);
/** Een zip zoals Windows, een Mac of VS Code hem maakt: zonder kenmerk van de editor. */
const vreemd = (files: Record<string, string>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([p, t]) => [p, strToU8(t)])) as Zippable);

const SPEL: ZipProject = {
  name: 'Café “vangen” 🎮',
  runnerId: 'play',
  entry: 'spel/start.py',
  files: {
    'spel/start.py': 'import play\n# één\n',
    'spel/speler.py': 'import play\r\n',
    'img/kat.png': 'data:image/png;base64,iVBORwD/',
    'logo.svg': '<svg/>',
    'foto.svg': 'data:image/svg+xml;base64,PHN2Zy8+',
    '.env': 'SLEUTEL=geheim',
    'leeg.txt': '',
  },
  folders: ['geluid', 'a/b'],
};

describe('downloaden en weer openen', () => {
  it('geeft precies hetzelfde project terug', () => {
    const uit = open(projectNaarZip(SPEL), 'iets-anders.zip');
    expect(uit).toEqual({
      naam: SPEL.name,
      runnerId: SPEL.runnerId,
      entry: SPEL.entry,
      files: SPEL.files,
      folders: SPEL.folders,
      overgeslagen: [],
    });
  });

  it('houdt een map om alles heen als die van de leerling zelf is', () => {
    const p = { ...SPEL, files: { 'spel/start.py': 'import play' }, folders: [] };
    expect(Object.keys(open(projectNaarZip(p)).files)).toEqual(['spel/start.py']);
  });

  it('een ander programma opent de zip gewoon', () => {
    // Het kenmerk staat in het commentaar van de zip: de docent ziet geen
    // extra bestand. Python leest zips strenger dan fflate.
    const map = mkdtempSync(join(tmpdir(), 'zip-'));
    try {
      const pad = join(map, 'p.zip');
      writeFileSync(pad, projectNaarZip(SPEL));
      const code =
        'import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps([z.testzip(), sorted(z.namelist()), z.comment.decode("ascii")[:17]]))';
      const [stuk, namen, merk] = JSON.parse(
        execFileSync('python3', ['-c', code, pad], { encoding: 'utf8' }),
      );
      expect(stuk).toBeNull();
      expect(namen).toEqual([...Object.keys(SPEL.files), 'geluid/', 'a/b/'].sort());
      expect(merk).toBe('coderius-project:');
      expect(readFileSync(pad).length).toBeGreaterThan(0);
    } finally {
      rmSync(map, { recursive: true });
    }
  });

  it('kan ook met meer bestanden dan er in het commentaar passen', () => {
    const files = Object.fromEntries(
      Array.from({ length: 900 }, (_, i) => [`${'map'.repeat(30)}/bestand${i}.rare`, 'tekst']),
    );
    const p = { ...SPEL, entry: 'main.py', files: { ...files, 'main.py': '' }, folders: [] };
    const uit = open(projectNaarZip(p));
    expect(uit.naam).toBe(SPEL.name);
    expect(Object.keys(uit.files)).toHaveLength(901);
  });
});

describe('een zip die de editor niet maakte', () => {
  it('haalt de map om alles heen weg, ook als het er twee zijn', () => {
    const uit = open(vreemd({ 'site/site/index.html': '<p>', 'site/site/css/stijl.css': 'p{}' }));
    expect(Object.keys(uit.files)).toEqual(['index.html', 'css/stijl.css']);
    expect(uit).toMatchObject({ runnerId: 'web', entry: 'index.html' });
  });

  it('laat weg wat een computer erbij zet', () => {
    const uit = open(
      vreemd({
        'spel/main.py': 'print(1)',
        'spel/.DS_Store': 'x',
        'spel/__pycache__/main.cpython-313.pyc': 'x',
        'spel/venv/lib/iets.py': 'x',
        '__MACOSX/spel/._main.py': 'x',
      }),
    );
    expect(uit.files).toEqual({ 'main.py': 'print(1)' });
    expect(uit.overgeslagen).toEqual([]);
  });

  it('leest een naam met een accent van een Mac zoals de leerling hem typt', () => {
    // NFD: de é als e met een los accent erachter.
    const uit = open(vreemd({ 'main.py': 'print(1)', 'cafe\u0301.txt': 'x' }));
    expect(Object.keys(uit.files)).toEqual(['main.py', 'caf\u00e9.txt']);
    // Finder zet er niet bij dat de naam UTF-8 is: bit 11 van de vlaggen uit.
    const zip = vreemd({ 'main.py': 'print(1)', 'cafe\u0301.txt': 'x' });
    for (let i = 0; i < zip.length - 10; i++) {
      if (zip[i] !== 0x50 || zip[i + 1] !== 0x4b) continue;
      if (zip[i + 2] === 3 && zip[i + 3] === 4) zip[i + 7] &= ~8;
      if (zip[i + 2] === 1 && zip[i + 3] === 2) zip[i + 9] &= ~8;
    }
    expect(Object.keys(open(zip).files)).toEqual(['main.py', 'caf\u00e9.txt']);
  });

  it('opent een zip in een zip', () => {
    const uit = open(zipSync({ 'Mijn spel.zip': projectNaarZip(SPEL) }));
    expect(uit.naam).toBe(SPEL.name);
  });

  it('noemt het project naar het bestand', () => {
    expect(naamUitBestand('Mijn-spel (1).zip')).toBe('Mijn-spel');
    expect(naamUitBestand('.zip')).toBe('Project');
  });

  it.each([
    ['import play', 'play'],
    ['import random, pygame', 'play'],
    ['from fastapi import FastAPI', 'fastapi'],
    ['from machine import Pin', 'micropython'],
    ['import csv', 'python'],
  ])('%s is een project met %s', (code, runnerId) => {
    expect(raadProject({ 'main.py': code })).toEqual({ runnerId, entry: 'main.py' });
  });

  it('vindt het startbestand van de projecten van CS50', () => {
    const cs50 = join(__dirname, '../../../../../sites/informatica/ide/static/cs50');
    const lees = (...paden: string[]) =>
      Object.fromEntries(
        paden.map((p) => [p.split('/').pop() ?? p, readFileSync(join(cs50, p), 'utf8')]),
      );
    expect(raadProject(lees('tictactoe/tictactoe.py', 'tictactoe/runner.py'))).toEqual({
      runnerId: 'play',
      entry: 'runner.py',
    });
    expect(raadProject(lees('pagerank/pagerank.py'))?.entry).toBe('pagerank.py');
  });

  it('een bestand zonder bekende soort is tekst als het tekst is', () => {
    const zip = zipSync({
      'main.py': strToU8('print(1)'),
      Dockerfile: strToU8('FROM python'),
      'data.db': new Uint8Array([0, 255, 1]),
      'logo.svg': strToU8('<svg/>'),
    });
    const { files } = open(zip);
    expect(files.Dockerfile).toBe('FROM python');
    expect(files['data.db']).toBe('data:application/octet-stream;base64,AP8B');
    // Een svg staat in een website als plaatje (vfs/bestanden.ts).
    expect(files['logo.svg']).toBe('data:image/svg+xml;base64,PHN2Zy8+');
  });
});

describe('wat niet open kan, zegt waarom', () => {
  const fout = (zip: Uint8Array, runners = RUNNERS) => {
    try {
      projectUitZip(zip, 'x.zip', runners);
    } catch (err) {
      expect(err).toBeInstanceOf(ZipFout);
      return (err as Error).message;
    }
    return null;
  };

  it('geen zip, een lege zip en een zip zonder iets dat draait', () => {
    expect(fout(strToU8('dit is geen zip, maar gewoon wat tekst'))).toContain('geen zip');
    expect(fout(projectNaarZip(SPEL).slice(0, 200))).toContain('geen zip');
    expect(fout(vreemd({}))).toContain('geen bestand dat de editor kan uitvoeren');
    expect(fout(vreemd({ 'verslag.txt': 'x' }))).toContain('.py-bestand of een .html-bestand');
  });

  it('een soort project dat deze editor niet heeft', () => {
    expect(fout(projectNaarZip(SPEL), ['python'])).toContain('kan deze editor niet openen');
  });

  it('te veel bestanden', () => {
    const veel = Object.fromEntries(
      Array.from({ length: MAX_ZIP_BESTANDEN + 1 }, (_, i) => [`${i}.py`, 'x']),
    );
    expect(fout(vreemd(veel))).toContain('te groot');
  });

  it('slaat een te groot bestand en een onmogelijk pad over, en noemt ze', () => {
    const zip = zipSync({
      'p/main.py': strToU8('print(1)'),
      'p/film.mp4': new Uint8Array(6 * 1024 * 1024),
      'p/wat?.py': strToU8('x'),
      '../buiten.py': strToU8('x'),
    });
    const uit = open(zip);
    expect(Object.keys(uit.files)).toEqual(['main.py']);
    expect(uit.overgeslagen).toEqual(['film.mp4', 'wat?.py', '../buiten.py']);
  });

  it('een kenmerk dat niet klopt, telt niet', () => {
    const files = { 'main.py': 'print(1)' };
    const zip = projectNaarZip({ ...SPEL, entry: 'toString', files, folders: [] });
    expect(open(zip)).toMatchObject({ runnerId: 'python', entry: 'main.py' });
  });
});
