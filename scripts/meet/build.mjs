// De gebouwde site van het meetscript: serveren, en de lessen erin vinden
// (meet-les-tabs.mjs).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative } from 'node:path';

const { lesVan } = createRequire(import.meta.url)('../../packages/shared/meet-selectie.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  // Voor --klik: Pyodide compileert zijn wasm alleen als stroom met dit type.
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript',
};

/** Serveert de build onder zijn eigen pad, zoals de hosting. */
export function serveer(build, basis) {
  const server = createServer((req, res) => {
    const pad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!pad.startsWith(basis)) {
      res.writeHead(404).end();
      return;
    }
    const rel = pad.slice(basis.length);
    const kandidaten = [rel, `${rel}.html`, join(rel, 'index.html')].map((p) => join(build, p));
    const bestand = kandidaten.find((p) => existsSync(p) && statSync(p).isFile());
    if (!bestand) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(bestand)] ?? 'application/octet-stream' });
    res.end(readFileSync(bestand));
  });
  return new Promise((klaar) => server.listen(0, '127.0.0.1', () => klaar(server)));
}

/** Mappen in de build waar geen lessen staan, en die groot zijn. */
const GEEN_LESSEN = ['assets', 'img', 'pyodide', 'oud'];

/** Het merk in de HTML van een les met tabbladen, en van een les die één scherm is. */
export const MET_TABS = 'data-les-tabs';
export const ZONDER_TABS = 'data-les-zonder-tabs';

/**
 * De lessen in de build met een van deze merken in hun HTML, als pad onder de
 * site. De hele build, niet alleen docs/: robotica heeft de Lego-auto en de
 * Golfbot in eigen docs-plugins, onder lego_auto/ en golfbot/.
 */
export function lessenIn(build, merken) {
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) {
        if (!GEEN_LESSEN.includes(relative(build, pad))) loop(pad);
        continue;
      }
      const les = lesVan(relative(build, map), naam);
      if (les === null) continue;
      const html = readFileSync(pad, 'utf8');
      if (merken.some((merk) => html.includes(merk))) uit.push(les);
    }
  };
  loop(build);
  return uit;
}
