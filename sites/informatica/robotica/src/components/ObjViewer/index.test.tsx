// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import type * as Three from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Het 3D-model in een tabblad dat dicht is. jsdom heeft geen WebGL en geen
// maten: de tekenaar en de lader zijn hier nagemaakt, de camera is die van
// three.js. Of het model te zien is, is in Chromium nagekeken.

const nep = vi.hoisted(() => ({
  camera: null as unknown,
  laadModel: null as null | ((gltf: unknown) => void),
  gevraagd: [] as string[],
  getekend: 0,
}));

vi.mock('@docusaurus/useBaseUrl', () => ({ default: (pad: string) => `/robotica${pad}` }));
vi.mock('three', async (origineel) => ({
  ...(await origineel<typeof Three>()),
  WebGLRenderer: class {
    domElement = document.createElement('canvas');
    setSize() {}
    dispose() {}
    render(_scene: unknown, camera: unknown) {
      nep.camera = camera;
      nep.getekend += 1;
    }
  },
}));
vi.mock('three/examples/jsm/libs/meshopt_decoder.module.js', () => ({ MeshoptDecoder: {} }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    setMeshoptDecoder() {}
    load(url: string, klaar: (gltf: unknown) => void) {
      nep.gevraagd.push(url);
      nep.laadModel = klaar;
    }
  },
}));

const THREE = await import('three');
const { default: ObjViewer } = await import('./index');

let maat = { breed: 0, hoog: 0 };
let meldMaat: () => void = () => {};
/** De beelden die de browser nog moet tekenen, op nummer. */
let beelden: Map<number, () => void>;

beforeEach(() => {
  maat = { breed: 0, hoog: 0 };
  nep.gevraagd = [];
  nep.getekend = 0;
  beelden = new Map();
  let nummer = 0;
  vi.stubGlobal('requestAnimationFrame', (bij: () => void) => {
    nummer += 1;
    beelden.set(nummer, bij);
    return nummer;
  });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => beelden.delete(n));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(bij: () => void) {
        meldMaat = bij;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => maat.breed);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => maat.hoog);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Een model van tien bij tien bij tien. */
function laadModel() {
  const groep = new THREE.Group();
  groep.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10)));
  act(() => nep.laadModel?.({ scene: groep }));
}

function volgendBeeld() {
  const nu = [...beelden.values()];
  beelden.clear();
  for (const teken of nu) teken();
}

function zetMaat(breed: number, hoog: number) {
  maat = { breed, hoog };
  act(() => meldMaat());
}

const camera = () => nep.camera as Three.PerspectiveCamera;

describe('ObjViewer in een tabblad', () => {
  it('haalt het model pas op als het tabblad opengaat, en maar één keer', () => {
    // De intro van de Lego-auto haalde bij het openen vier modellen op, samen
    // 94 MB, ook als de leerling bij de uitleg bleef.
    render(<ObjViewer src="/models/golfer.glb" />);
    volgendBeeld();
    expect(nep.gevraagd).toEqual([]);
    expect(nep.getekend).toBe(0);
    zetMaat(931, 368);
    zetMaat(0, 0);
    zetMaat(931, 368);
    expect(nep.gevraagd).toEqual(['/robotica/models/golfer.glb']);
  });

  it('stopt met tekenen als de leerling naar een andere pagina gaat', () => {
    // De lus liep door na het vertrek: elke pagina met een model kwam erbij.
    maat = { breed: 931, hoog: 368 };
    const { unmount } = render(<ObjViewer src="/models/golfer.glb" />);
    volgendBeeld();
    expect(beelden.size).toBe(1);
    unmount();
    expect(beelden.size).toBe(0);
    // Een model dat daarna nog binnenkomt, doet niets meer.
    expect(() => laadModel()).not.toThrow();
  });

  it('toont het model ook als het binnenkomt terwijl het tabblad weer dicht is', () => {
    // Zonder maat is de verhouding 0/0. De camera kwam dan op NaN te staan, en
    // bleef daar toen het tabblad openging: een leeg vak.
    render(<ObjViewer src="/models/golfer.glb" />);
    zetMaat(931, 368);
    zetMaat(0, 0);
    laadModel();
    zetMaat(931, 368);
    volgendBeeld();
    const dicht = camera().position.toArray();
    expect(dicht.every(Number.isFinite)).toBe(true);

    cleanup();
    maat = { breed: 931, hoog: 368 };
    render(<ObjViewer src="/models/golfer.glb" />);
    laadModel();
    volgendBeeld();
    const open = camera().position.toArray();
    dicht.forEach((v, i) => expect(v).toBeCloseTo(open[i], 5));
  });

  it('houdt de camera als het tabblad daarna dicht en weer open gaat', () => {
    maat = { breed: 931, hoog: 368 };
    render(<ObjViewer src="/models/golfer.glb" />);
    laadModel();
    volgendBeeld();
    const eerst = camera().position.toArray();
    zetMaat(0, 0);
    zetMaat(931, 368);
    volgendBeeld();
    camera()
      .position.toArray()
      .forEach((v, i) => expect(v).toBeCloseTo(eerst[i], 5));
  });
});

describe('de modellen in static/models', () => {
  const SITE = join(__dirname, '../../..');
  const modellen = readdirSync(join(SITE, 'static/models'));

  it('zijn compacte GLB-bestanden van hooguit 3 MB', () => {
    // Ze stonden er als OBJ: platte tekst, tot 50 MB per model.
    expect(modellen.length).toBeGreaterThan(0);
    for (const naam of modellen) {
      const bytes = readFileSync(join(SITE, 'static/models', naam));
      expect(bytes.length, naam).toBeLessThan(3 * 1024 * 1024);
      expect(bytes.toString('latin1', 0, 4), naam).toBe('glTF');
      const kop = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      expect(kop.extensionsRequired, naam).toContain('EXT_meshopt_compression');
    }
  });

  it('staan elk in een les, en elke les noemt een model dat bestaat', () => {
    const genoemd = ['lego_auto/intro.md', 'golfbot/intro.md'].flatMap((les) =>
      Array.from(
        readFileSync(join(SITE, les), 'utf8').matchAll(/<ObjViewer src="\/models\/([^"]+)" \/>/g),
        (m) => m[1],
      ),
    );
    expect(genoemd.sort()).toEqual([...modellen].sort());
  });
});
