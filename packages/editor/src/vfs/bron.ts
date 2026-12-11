import { isTekstbestand } from './bestanden';
import type { ProjectTemplate, TemplateBron } from './types';

// Haalt de bestanden van een startproject op (zie TemplateBron). Tekst blijft
// tekst; wat geen tekst is, wordt een data:-URL, zoals bij een upload
// (vfs/bestanden.ts). Eén bestand dat niet aankomt, en er komt geen project:
// een Shopping zonder shopping.csv valt pas bij de eerste run om, met een
// melding die niets met de leerling te maken heeft.

const SOORT: Record<string, string> = {
  ttf: 'font/ttf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

function alsDataUrl(pad: string, bytes: Uint8Array): string {
  const ext = pad.split('.').pop()?.toLowerCase() ?? '';
  let binair = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binair += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${SOORT[ext] ?? 'application/octet-stream'};base64,${btoa(binair)}`;
}

/** `basis` is de baseUrl van de site, met een slash erachter. */
export async function haalBron(
  basis: string,
  bron: TemplateBron,
  haal: (adres: string) => Promise<Response> = fetch,
): Promise<Record<string, string>> {
  const paren = await Promise.all(
    bron.paden.map(async (pad) => {
      const adres = `${basis}${bron.map}/${pad}`;
      const antwoord = await haal(adres);
      if (!antwoord.ok) throw new Error(`${adres}: ${antwoord.status}`);
      const inhoud = isTekstbestand(pad)
        ? await antwoord.text()
        : alsDataUrl(pad, new Uint8Array(await antwoord.arrayBuffer()));
      return [pad, inhoud] as const;
    }),
  );
  return Object.fromEntries(paren);
}

/**
 * De bestanden van een nieuw project uit een startproject: de vaste bestanden
 * van de template plus wat de bron ophaalt. Ontbreekt het startbestand, dan
 * is er geen project: de editor opende anders een lege tab.
 */
export async function bestandenVan(
  template: ProjectTemplate,
  basis: string,
  haal: (adres: string) => Promise<Response> = fetch,
): Promise<Record<string, string>> {
  const opgehaald = template.bron ? await haalBron(basis, template.bron, haal) : {};
  const files = { ...template.files, ...opgehaald };
  if (!Object.hasOwn(files, template.entry)) {
    throw new Error(`${template.id}: het startbestand ${template.entry} ontbreekt`);
  }
  return files;
}
