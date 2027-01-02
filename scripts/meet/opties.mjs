// De vlaggen van het meetscript (meet-les-tabs.mjs; wat ze doen, staat daar).

import { createRequire } from 'node:module';

const { deelVan } = createRequire(import.meta.url)('../../packages/shared/meet-selectie.js');

/** @param {string[]} argumenten */
export function leesOpties(argumenten) {
  const heeft = (vlag) => argumenten.includes(`--${vlag}`);
  const waarden = (vlag) =>
    argumenten.filter((a) => a.startsWith(`--${vlag}=`)).map((a) => a.slice(vlag.length + 3));
  // Met `--deel=2/4` het tweede van vier delen: elke vierde les, vanaf de
  // tweede. De job `schermen` meet een hele cursus zo op meer runners naast
  // elkaar (schermenMatrix in packages/shared/wijzigingen.js).
  const [deel, delen] = (waarden('deel')[0] ?? '1/1').split('/').map(Number);
  try {
    deelVan([], deel, delen);
  } catch {
    throw new Error(
      `--deel=${waarden('deel')[0]}: schrijf --deel=<deel>/<delen>, zoals --deel=2/4`,
    );
  }
  const klik = heeft('klik');
  const vasteWacht = heeft('vaste-wacht');
  return {
    site: argumenten.find((a) => !a.startsWith('--')) ?? 'web',
    alsJson: heeft('json'),
    // De vaste wachttijd per scherm van vóór `wachtOpRust`: om een meting van
    // toen na te spelen, of de twee naast elkaar te leggen.
    vasteWacht,
    // Waar de tijd blijft: laden, klikken, wachten en meten, opgeteld over
    // alle lessen. De som is meer dan de looptijd: er lopen lessen tegelijk.
    profiel: heeft('profiel'),
    alleen: waarden('les'),
    tegelijk: Math.max(1, Number(waarden('tegelijk')[0] ?? 4)),
    deel,
    delen,
    klik,
    open: heeft('open'),
    zonderPython: !klik && !vasteWacht && !heeft('met-python'),
    verborgenBalken: heeft('verborgen-balken'),
    lijstDicht: heeft('lijst-dicht'),
    streng: heeft('streng'),
    bronnen: waarden('bronnen')[0],
  };
}
