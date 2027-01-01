import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// De site stond tot januari 2027 op "en", zoals het sjabloon van SvelteKit:
// een schermlezer las de Nederlandse tekst dan met Engelse uitspraak voor, en
// Chrome bood aan om te vertalen.
it('de pagina zegt dat hij Nederlands is', () => {
  const html = readFileSync(fileURLToPath(new URL('./app.html', import.meta.url)), 'utf8');
  expect(html).toContain('<html lang="nl">');
});
