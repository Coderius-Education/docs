// Wanneer een scherm klaar is om gemeten te worden (meet-les-tabs.mjs).

import { staatStil } from './in-de-pagina.mjs';

/**
 * Wacht tot het scherm stilstaat. De les rekent na een wissel van tabblad of
 * stap zelf nog: kleinere letters (pasCode), de vrije ruimte (speling), een
 * lettertype of een plaatje dat binnenkomt, een oefenveld dat zijn maat
 * neemt. Eerst wachtte het script daar een vaste 550 ms op, bij elk scherm;
 * in een brede run was dat meer dan de helft van de meettijd, en CI wachtte
 * er acht minuten op. Op de meeste schermen verandert er na het eerste beeld
 * niets meer.
 *
 * Stil is: `stil` ms lang dezelfde maten (de pagina, het paneel, en in het
 * paneel elk codeblok, plaatje en oefenveld, met de lettergrootte van de
 * code), zonder een beeld dat op zich liet wachten, elk lettertype geladen,
 * elk plaatje in beeld binnen, geen aanvraag meer onderweg en geen onderdeel
 * dat nog laadt. Na `max` ms meet het script hoe dan ook (een onderdeel dat
 * laadt, krijgt LADEN_MAX); een scherm dat dan niet past, krijgt verderop
 * nog een tweede meting.
 */
const RUST = { stil: 150, max: 1500 };
const RUST_TELEFOON = { stil: 50, max: 500 };
/** Een beeld dat zo lang op zich liet wachten: de pagina was bezig, niet stil. */
const LANG_BEELD = 100;
/**
 * Zo lang wacht het script op een onderdeel dat zelf zegt dat het nog laadt
 * (`data-status="laden"`, het blokprogramma van robotica: Blockly tekent de
 * blokken pas als het vlak te zien is). Op een drukke runner stond het er na
 * anderhalve seconde niet altijd, en dan mat het script een leeg vlak: met
 * de vaste wachttijd in twee van de 1197 metingen van robotica, 53 en 343
 * pixels te kort.
 */
const LADEN_MAX = 8000;

/**
 * De aanvragen van een pagina die nog lopen. Een onderdeel dat zijn code pas
 * ophaalt als zijn stap opengaat (het blokprogramma van robotica laadt
 * Blockly dan), staat er nog niet als de rest van het scherm al stilstaat:
 * zonder hierop te wachten mat het script vijf schermen van robotica voordat
 * het blokprogramma er stond. De runtime van Python telt niet mee: die laadt
 * een oefenveld bij het openen van de les, los van het scherm dat open staat,
 * en daar wachtte het script ook eerst niet op.
 */
const lopend = new WeakMap();
export function volgAanvragen(pagina) {
  const bezig = new Set();
  lopend.set(pagina, bezig);
  pagina.on('request', (aanvraag) => {
    if (!/\/pyodide\//.test(aanvraag.url())) bezig.add(aanvraag);
  });
  pagina.on('requestfinished', (aanvraag) => bezig.delete(aanvraag));
  pagina.on('requestfailed', (aanvraag) => bezig.delete(aanvraag));
}

export async function wachtOpRust(pagina, id, telefoon) {
  const { stil, max } = telefoon ? RUST_TELEFOON : RUST;
  const bezig = lopend.get(pagina);
  const begin = Date.now();
  for (;;) {
    const over = Math.max(stil, max - (Date.now() - begin));
    await pagina.evaluate(staatStil, [id, stil, over, LANG_BEELD, LADEN_MAX]);
    if (!bezig?.size || Date.now() - begin >= max) return;
    // Er loopt nog een aanvraag: wachten tot hij binnen is, en dan opnieuw
    // tot het scherm stilstaat.
    while (bezig.size && Date.now() - begin < max) await pagina.waitForTimeout(20);
  }
}
