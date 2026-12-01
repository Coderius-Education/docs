import { describe, expect, it } from 'vitest';
import config from '../../docusaurus.config';

// De runtime van Pyodide hoort niet in de precache van de PWA: de speeltuin
// vraagt hem met ?v=<versie> en src/sw.js cachet hem per versie. In de
// precache haalde een geïnstalleerde app 1,2 MB op voor niets, en antwoordde
// de PWA (die de query weglaat) dubbel op elk verzoek, met een
// InvalidStateError. Na de build controleren: build/sw.js noemt geen
// "pyodide/" in zijn manifest.

type PluginEntry = [string, Record<string, unknown>] | string;

describe('de PWA van play', () => {
  it('laat pyodide/ buiten de precache', () => {
    const pwa = (config.plugins as PluginEntry[]).find(
      (p) => Array.isArray(p) && p[0] === '@docusaurus/plugin-pwa',
    ) as [string, { injectManifestConfig?: { globIgnores?: string[] } }] | undefined;
    expect(pwa, 'plugin-pwa staat in de config').toBeDefined();
    expect(pwa?.[1].injectManifestConfig?.globIgnores).toContain('pyodide/**');
  });

  // In deze twee manifesten staat de commit van de build. In de precache was
  // hun revisie in sw.js bij elke commit anders: elke deploy gaf elke leerling
  // een nieuwe service worker, ook zonder wijziging aan de cursus, en CI mat
  // de schermen van play bij elke run opnieuw (packages/shared/build-hash.js).
  // Na de build controleren: build/sw.js noemt ze niet.
  it('laat de manifesten met de commit van de build buiten de precache', () => {
    const pwa = (config.plugins as PluginEntry[]).find(
      (p) => Array.isArray(p) && p[0] === '@docusaurus/plugin-pwa',
    ) as [string, { injectManifestConfig?: { globIgnores?: string[] } }] | undefined;
    const overslaan = pwa?.[1].injectManifestConfig?.globIgnores ?? [];
    expect(overslaan).toContain('effective-settings.json');
    expect(overslaan).toContain('sidebar-manifest.json');
  });
});
