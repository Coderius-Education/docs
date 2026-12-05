import { algemeneConfig } from '@coderius/checker/algemeen';
import { storageKey } from '@coderius/shared/opslag';

// Project bekijken: de algemene nakijker (packages/checker/src/algemeen.ts).
// Een meesterproef hoort bij geen cursus, dus er is geen conceptenlijst: de
// pagina laat zien wat er in het project zit, en de docent leest de code,
// zet er vragen bij en schrijft zijn opmerkingen.
export const meesterproefConfig = algemeneConfig({
  storageKey: storageKey('meesterproef', 'projectBekijken.docentUnlocked'),
  naam: 'Meesterproef',
  beeldenKop: 'Beelden van je project',
});
