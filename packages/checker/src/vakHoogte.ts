// Hoe hoog een vak van het rapport mag zijn op een pagina die op één scherm
// past (config.compact): wat er op het scherm over is onder het vak, tot de
// footer. Het vak schuift zelf als zijn inhoud hoger is, zodat de pagina dat
// niet hoeft te doen. Met een vaste hoogte was op 1280×720 de laatste rij van
// de tabel half te zien, terwijl er op een groter scherm ruimte over was.

/** Een vak wordt nooit lager dan dit: dan schuift de pagina liever. */
export const KLEINSTE_VAK = 240;

/** De ruimte onder het rapport: de marge van de pagina boven de footer (2rem), en iets speling. */
const MARGE_ONDER = 36;

export function vakHoogte(maten: {
  /** De hoogte van het venster. */
  venster: number;
  /** De bovenkant van het vak, vanaf de bovenkant van de pagina. */
  boven: number;
  /** De hoogte van de footer; 0 als er geen is. */
  footer: number;
}): number {
  const ruimte = maten.venster - maten.boven - maten.footer - MARGE_ONDER;
  return Math.max(KLEINSTE_VAK, Math.floor(ruimte));
}
