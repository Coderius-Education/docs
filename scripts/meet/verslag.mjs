// Wat het meetscript over de metingen zegt (meet-les-tabs.mjs): het verslag
// voor een mens, en met --streng wat er fout is. Alleen rekenwerk en tekst, geen
// browser; packages/shared/meet-verslag.test.ts pint beide vast.

import { createRequire } from 'node:module';

const { VOLLE_SCHERMEN, versplinterd } = createRequire(import.meta.url)(
  '../../packages/shared/meet-selectie.js',
);

/** Zoveel regels laat een editor in een tabblad zien (MIN_REGELS in PyRunner/opmaak.ts). */
export const MIN_EDITOR = 6;
/**
 * Minder regels is met --streng een fout: zo laag gaat geen veld (de
 * CodeExercise van python-runner houdt er vijf over).
 */
export const KLEINSTE_EDITOR = 5;

/** Wat `--klik` na een klik meet, en hoe het verslag die klik noemt. */
const NA_EEN_KLIK = [
  ['naUitvoeren', 'Uitvoeren'],
  ['naStappen', 'Stap voor stap'],
  ['naHulp', 'Tip en Oplossing in het veld'],
  ['naAntwoord', 'een antwoord op de vraag'],
  ['naPuzzel', 'Controleer in de puzzel'],
];

/** De maat zoals hij in een meting staat. */
export const naamVan = (scherm) => `${scherm.width}x${scherm.height}`;
const naam = (les) => les.replace(/^docs\//, '');

/**
 * Versplinterd: twee schermen na elkaar die samen op het kleinste scherm
 * passen (zie versplinterd in meet-selectie.js).
 */
export function splintersIn(rijen, schermen) {
  const kleinste = naamVan(schermen.find((s) => !s.telefoon));
  const perLes = new Map();
  for (const r of rijen.filter((r) => r.scherm === kleinste))
    perLes.set(r.les, [...(perLes.get(r.les) ?? []), r]);
  return [...perLes].flatMap(([les, deze]) => versplinterd(deze).map((v) => ({ les, ...v })));
}

/** Het verslag, per onderwerp een kop met wat er niet past. */
export function verslag({
  site,
  schermen,
  klik,
  open,
  rijen,
  tabrijen,
  zonderTabs,
  splinters,
  dubbeleIds,
  opnieuwOpgebouwd,
  kolomBreedte,
  teVroeg,
}) {
  const regels = [];
  const zeg = (tekst) => regels.push(tekst);
  for (const { width, height } of schermen.filter((s) => !s.telefoon)) {
    const scherm = `${width}x${height}`;
    const deze = rijen.filter((r) => r.scherm === scherm);
    const past = deze.filter((r) => r.over <= 0);
    zeg(`\n## ${scherm}: ${past.length} van ${deze.length} schermen passen\n`);
    zeg('| Les | Tabblad of stap | Velden | Te lang (px) |');
    zeg('|---|---|---:|---:|');
    for (const r of deze.filter((r) => r.over > 0).sort((a, b) => b.over - a.over))
      zeg(`| ${naam(r.les)} | ${r.tab} | ${r.velden} | ${r.over} |`);
    const dubbel = tabrijen.filter((t) => t.scherm === scherm && t.regels > 1);
    zeg(
      dubbel.length
        ? `\nDe rij tabbladen staat op meer dan één regel in: ${dubbel.map((t) => naam(t.les)).join(', ')}.`
        : '\nDe rij tabbladen staat in elke les op één regel.',
    );
  }
  if (klik) {
    for (const [veld, wat] of NA_EEN_KLIK) {
      const gemeten = rijen.filter((r) => r[veld] !== undefined);
      const telang = gemeten.filter((r) => r.over <= 0 && r[veld] > 0);
      zeg(
        `\n## Na een klik op ${wat}: ${telang.length} van ${gemeten.length} metingen niet meer passend\n`,
      );
      for (const r of telang.sort((a, b) => b[veld] - a[veld]))
        zeg(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r[veld]} px te lang`);
    }
  }
  if (open) {
    const gemeten = rijen.filter((r) => r.naOpen !== undefined);
    const telang = gemeten.filter((r) => r.over <= 0 && r.naOpen > 0);
    zeg(
      `\n## Met een uitklapblok open: ${telang.length} van ${gemeten.length} metingen niet meer passend\n`,
    );
    for (const r of telang.sort((a, b) => b.naOpen - a.naOpen))
      zeg(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}: "${r.naOpenBlok}" ${r.naOpen} px te lang`);
    const alles = gemeten.filter((r) => r.over <= 0 && r.naAllesOpen > 0 && r.open.length > 1);
    zeg(
      `\n## Met alle uitklapblokken tegelijk open (schermen met meer dan één): ${alles.length} niet meer passend\n`,
    );
    for (const r of alles.sort((a, b) => b.naAllesOpen - a.naAllesOpen))
      zeg(
        `- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r.naAllesOpen} px te lang (${r.open.map((o) => `"${o.blok}"`).join(', ')})`,
      );
  }
  // Per tabblad één keer, op het kleinste brede scherm.
  const [smal] = schermen.filter((s) => !s.telefoon);
  const dubbeleRij = new Map();
  for (const r of rijen.filter((r) => r.scherm === `${smal.width}x${smal.height}`))
    if (r.stapregels > 1) dubbeleRij.set(`${naam(r.les)} | ${r.tab.split(' › ')[0]}`, r.stapregels);
  zeg(`\n## Een rij stappen op meer dan één regel: ${dubbeleRij.size} tabbladen\n`);
  for (const [waar, regels] of dubbeleRij) zeg(`- ${waar}: ${regels} regels`);
  const metLink = rijen.filter((r) => r.volgendeLes);
  zeg(`\n## De link naar de volgende les naast de knop Volgende: ${metLink.length} schermen\n`);
  for (const r of metLink) zeg(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}`);
  const breed = rijen.filter((r) => r.zijwaarts > 0);
  zeg(`\n## Zijwaarts schuiven: ${breed.length} schermen\n`);
  for (const r of breed.sort((a, b) => b.zijwaarts - a.zijwaarts))
    zeg(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r.zijwaarts} px te breed`);
  // Wat een scherm dat past toch verbergt, op het kleinste brede scherm.
  const [eerste] = schermen.filter((s) => !s.telefoon);
  const klein = rijen.filter((r) => r.scherm === `${eerste.width}x${eerste.height}`);
  const af = klein.filter((r) => r.afgesneden > 0);
  zeg(`\n## Code zijwaarts afgesneden: ${af.length} schermen\n`);
  for (const r of af.sort((a, b) => b.afgesneden - a.afgesneden))
    zeg(`- ${naam(r.les)} | ${r.tab}: ${r.afgesneden} px verborgen`);
  const gebroken = klein.filter((r) => r.afgebroken > 0);
  zeg(`\n## Een regel code die afbreekt: ${gebroken.length} schermen\n`);
  for (const r of gebroken) zeg(`- ${naam(r.les)} | ${r.tab}`);
  const kleiner = klein.filter((r) => r.letters < 14);
  zeg(`\n## Code met kleinere letters: ${kleiner.length} schermen\n`);
  for (const r of kleiner.sort((a, b) => a.letters - b.letters).slice(0, 20))
    zeg(`- ${naam(r.les)} | ${r.tab}: ${r.letters} px`);
  const vak = klein.filter((r) => r.schuift.length > 0);
  zeg(`\n## Een programma in een vak dat schuift: ${vak.length} schermen\n`);
  for (const r of vak)
    for (const v of r.schuift)
      zeg(`- ${naam(r.les)} | ${r.tab}: ${v.zichtbaar} van de ${v.regels} regels te zien`);
  const weinig = klein.filter((r) =>
    (r.editors ?? []).some((e) => e.zichtbaar < Math.min(MIN_EDITOR, e.regels)),
  );
  zeg(`\n## Een editor met minder dan ${MIN_EDITOR} regels in beeld: ${weinig.length} schermen\n`);
  for (const r of weinig)
    for (const e of r.editors)
      zeg(`- ${naam(r.les)} | ${r.tab}: ${e.zichtbaar} van de ${e.regels} regels te zien`);
  const zonder = klein.filter((r) => r.kleinZonderVergroting > 0);
  zeg(
    `\n## Plaatjes onder een derde van hun grootte: ${klein.filter((r) => r.klein > 0).length} schermen, waarvan ${zonder.length} zonder vergroting\n`,
  );
  for (const r of zonder) zeg(`- ${naam(r.les)} | ${r.tab}`);
  for (const { width, height } of schermen.filter((sch) => !sch.telefoon)) {
    const scherm = `${width}x${height}`;
    const deze = zonderTabs.filter((r) => r.scherm === scherm);
    const telang = deze.filter((r) => r.over > 0).sort((a, b) => b.over - a.over);
    zeg(
      `\n## ${scherm}, pagina's zonder tabbladen: ${deze.length - telang.length} van ${deze.length} passen\n`,
    );
    for (const r of telang) zeg(`- ${naam(r.les)}: ${r.over} px te lang`);
  }
  const zonderKlein = zonderTabs.filter((r) => r.scherm === `${eerste.width}x${eerste.height}`);
  const zonderAf = zonderKlein.filter((r) => r.afgesneden > 0);
  zeg(`\n## Pagina's zonder tabbladen, code zijwaarts afgesneden: ${zonderAf.length}\n`);
  for (const r of zonderAf.sort((a, b) => b.afgesneden - a.afgesneden))
    zeg(`- ${naam(r.les)}: ${r.afgesneden} px verborgen`);
  const zonderGebroken = zonderKlein.filter((r) => r.afgebroken > 0);
  zeg(`\n## Pagina's zonder tabbladen, een regel code die afbreekt: ${zonderGebroken.length}\n`);
  for (const r of zonderGebroken)
    zeg(
      `- ${naam(r.les)}: ${r.afgebroken} blokken${r.afgebrokenCode ? `, waarvan ${r.afgebrokenCode} met een taal` : ''}`,
    );
  zeg(
    `\n## Schermen die samen op één scherm passen: ${splinters.length}${VOLLE_SCHERMEN.includes(site) ? '' : ' (in deze cursus geen fout)'}\n`,
  );
  for (const v of splinters)
    zeg(`- ${naam(v.les)}: ${v.eerste} en ${v.tweede} (dan nog ${v.over} px vrij)`);
  const gevuld = rijen
    .filter((r) => r.scherm === `${eerste.width}x${eerste.height}` && typeof r.inhoud === 'number')
    .map((r) => {
      const ruimte = r.inhoud - r.over;
      return ruimte > 0 ? Math.min(1, r.inhoud / ruimte) : 1;
    });
  if (gevuld.length)
    zeg(
      `\nGemiddeld is een scherm voor ${Math.round((gevuld.reduce((a, b) => a + b, 0) / gevuld.length) * 100)}% gevuld; ${gevuld.filter((g) => g < 0.5).length} van de ${gevuld.length} voor minder dan de helft.`,
    );
  zeg(`\n## Dubbele id's: ${dubbeleIds.length} pagina's\n`);
  for (const d of dubbeleIds) zeg(`- ${naam(d.les)}: ${d.dubbel.join(', ')}`);
  zeg(`\n## Pagina's die React opnieuw opbouwt: ${opnieuwOpgebouwd.size}\n`);
  for (const [les, melding] of opnieuwOpgebouwd) zeg(`- ${naam(les)}: ${melding}`);
  if (kolomBreedte !== null)
    zeg(`\nDe les gebruikt ${kolomBreedte}% van de breedte naast de lessenlijst.`);
  if (teVroeg.length) {
    zeg(`\n## Pas bij de tweede meting passend: ${teVroeg.length} schermen\n`);
    for (const r of teVroeg) zeg(`- ${r.les} | ${r.id} | ${r.scherm}`);
  }
  return regels.join('\n');
}

/**
 * Wat er met --streng fout is.
 *
 * `uitzonderingen`: de schermen die bewust niet passen, met een reden
 * (scripts/meet-les-tabs-uitzonderingen.json).
 */
export function foutenIn({
  site,
  rijen,
  tabrijen,
  zonderTabs,
  splinters,
  dubbeleIds,
  opnieuwOpgebouwd,
  uitzonderingen,
}) {
  const bewust = (les, tab) =>
    uitzonderingen.some(
      (u) => u.site === site && u.les === les && (u.tab === undefined || u.tab === tab),
    );
  const fouten = [];
  for (const r of rijen) {
    if (bewust(r.les, r.tab)) continue;
    if (!r.telefoon && r.over > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: ${r.over} px te lang`);
    // Alleen met --klik: een scherm dat past tot je iets aanklikt, past niet.
    else
      for (const [veld, wat] of NA_EEN_KLIK)
        if (r[veld] > 0)
          fouten.push(
            `${r.les} | ${r.tab} | ${r.scherm}: ${r[veld]} px te lang na een klik op ${wat}`,
          );
    if (r.zijwaarts > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: ${r.zijwaarts} px te breed`);
    if (!r.telefoon && r.afgesneden > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: code ${r.afgesneden} px afgesneden`);
    for (const e of r.telefoon ? [] : (r.editors ?? []))
      if (e.zichtbaar < Math.min(KLEINSTE_EDITOR, e.regels))
        fouten.push(
          `${r.les} | ${r.tab} | ${r.scherm}: de editor laat ${e.zichtbaar} van de ${e.regels} regels zien`,
        );
  }
  for (const t of tabrijen)
    if (t.regels > 1 && !bewust(t.les))
      fouten.push(`${t.les} | ${t.scherm}: de rij tabbladen staat op ${t.regels} regels`);
  for (const r of zonderTabs) {
    if (bewust(r.les)) continue;
    if (!r.telefoon && r.over > 0) fouten.push(`${r.les} | ${r.scherm}: ${r.over} px te lang`);
    if (r.zijwaarts > 0) fouten.push(`${r.les} | ${r.scherm}: ${r.zijwaarts} px te breed`);
    if (!r.telefoon && r.afgesneden > 0)
      fouten.push(`${r.les} | ${r.scherm}: code ${r.afgesneden} px afgesneden`);
    // Een foutmelding of uitvoer van de terminal mag afbreken, code niet.
    if (!r.telefoon && r.afgebrokenCode > 0)
      fouten.push(
        `${r.les} | ${r.scherm}: ${r.afgebrokenCode} codeblokken met een regel die afbreekt`,
      );
  }
  for (const d of dubbeleIds)
    if (!bewust(d.les)) fouten.push(`${d.les}: dubbele id's ${d.dubbel.join(', ')}`);
  // Geen uitzondering mogelijk: dit is altijd een fout in de HTML.
  for (const les of opnieuwOpgebouwd.keys())
    fouten.push(
      `${les}: React bouwt de pagina na het laden opnieuw op (#418). De browser leest de HTML anders dan React, bijvoorbeeld door een <summary> zonder lege regel eronder of tekst in een <iframe>`,
    );
  if (VOLLE_SCHERMEN.includes(site))
    for (const v of splinters)
      if (!bewust(v.les, v.eerste) && !bewust(v.les, v.tweede))
        fouten.push(
          `${v.les} | ${v.eerste} en ${v.tweede}: passen samen op één scherm (dan nog ${v.over} px vrij); zet ze bij elkaar`,
        );
  return fouten;
}
