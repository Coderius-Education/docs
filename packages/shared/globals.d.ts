// Wat Matomo op de pagina zet (matomo.js en plugins/matomo-client-module.js).
// Zonder siteId, in de ontwikkelserver of met een adblocker is het er niet.
interface Window {
  _paq?: unknown[][];
  Matomo?: {
    getAsyncTracker?: () => { isUserOptedOut: () => boolean } | undefined;
  };
}
