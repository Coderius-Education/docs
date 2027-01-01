// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import type * as Three from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Het 3D-model in een tabblad dat dicht is. jsdom heeft geen WebGL en geen
// maten: de tekenaar en de lader zijn hier nagemaakt, de camera is die van
// three.js. Of het model te zien is, is in Chromium nagekeken.

const nep = vi.hoisted(() => ({
  camera: null as unknown,
  laadModel: null as null | ((obj: unknown) => void),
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
    }
  },
}));
vi.mock('three/examples/jsm/loaders/OBJLoader.js', () => ({
  OBJLoader: class {
    load(_url: string, klaar: (obj: unknown) => void) {
      nep.laadModel = klaar;
    }
  },
}));

const THREE = await import('three');
const { default: ObjViewer } = await import('./index');

let maat = { breed: 0, hoog: 0 };
let meldMaat: () => void = () => {};

beforeEach(() => {
  maat = { breed: 0, hoog: 0 };
  vi.stubGlobal('requestAnimationFrame', () => 0);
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
  act(() => nep.laadModel?.(groep));
}

function zetMaat(breed: number, hoog: number) {
  maat = { breed, hoog };
  act(() => meldMaat());
}

const camera = () => nep.camera as Three.PerspectiveCamera;

describe('ObjViewer in een tabblad', () => {
  it('toont het model ook als het laadde terwijl het tabblad dicht was', () => {
    // Zonder maat is de verhouding 0/0. De camera kwam dan op NaN te staan, en
    // bleef daar toen het tabblad openging: een leeg vak.
    render(<ObjViewer src="/models/golfer.obj" />);
    laadModel();
    zetMaat(931, 368);
    const dicht = camera().position.toArray();
    expect(dicht.every(Number.isFinite)).toBe(true);

    cleanup();
    maat = { breed: 931, hoog: 368 };
    render(<ObjViewer src="/models/golfer.obj" />);
    laadModel();
    const open = camera().position.toArray();
    dicht.forEach((v, i) => expect(v).toBeCloseTo(open[i], 5));
  });

  it('houdt de camera als het tabblad daarna dicht en weer open gaat', () => {
    maat = { breed: 931, hoog: 368 };
    render(<ObjViewer src="/models/golfer.obj" />);
    laadModel();
    const eerst = camera().position.toArray();
    zetMaat(0, 0);
    zetMaat(931, 368);
    camera()
      .position.toArray()
      .forEach((v, i) => expect(v).toBeCloseTo(eerst[i], 5));
  });
});
