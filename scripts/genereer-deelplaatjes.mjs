#!/usr/bin/env node
// Maakt het deelplaatje van elke site: static/img/deelplaatje.png, wat WhatsApp
// of Teams toont als iemand een link deelt. De tekening komt uit
// packages/shared/huisstijl/deelplaatje.js.
//
//   CHROMIUM=/pad/naar/chromium node scripts/genereer-deelplaatjes.mjs
//
// Draai na een wijziging aan huisstijl/ of een nieuwe cursus. Een png is per
// versie van Chromium net anders, dus deelplaatjes.json onthoudt van welke
// tekening hij komt; deelplaatje.test.ts legt die naast de bron.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = path.join(ROOT, 'packages', 'shared');
const require = createRequire(path.join(SHARED, 'package.json'));
const { alleSiteMappen } = require('./sites');
const { DEELPLAATJE } = require('./huisstijl');
const { deelplaatjeSvg, sha256, BREEDTE, HOOGTE } = require('./huisstijl/deelplaatje');

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const pagina = await browser.newPage({ viewport: { width: BREEDTE, height: HOOGTE } });
const lijst = {};
for (const { id, dir } of alleSiteMappen()) {
  const svg = deelplaatjeSvg(id);
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
  const png = await pagina.screenshot();
  const doel = path.join(ROOT, dir, 'static', DEELPLAATJE);
  fs.mkdirSync(path.dirname(doel), { recursive: true });
  fs.writeFileSync(doel, png);
  lijst[id] = { svg: sha256(svg), png: sha256(png) };
  console.log(`${path.relative(ROOT, doel)}  ${Math.round(png.length / 1000)} kB`);
}
await browser.close();
fs.writeFileSync(
  path.join(SHARED, 'huisstijl', 'deelplaatjes.json'),
  `${JSON.stringify(lijst, null, 2)}\n`,
);
