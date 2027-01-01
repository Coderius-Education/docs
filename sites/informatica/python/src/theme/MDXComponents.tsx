import Antwoordblad from '@coderius/shared/components/Antwoordblad';
import Handout from '@coderius/shared/components/Handout';
import LesTabs, {
  LesDoel,
  LesHulp,
  LesLeerdoel,
  LesReeks,
  LesStap,
  LesStappen,
  LesTab,
  LesVeld,
  LesVoorbeeld,
} from '@coderius/shared/components/LesTabs';
import NaslagZoeker from '@coderius/shared/components/NaslagZoeker';
import Puzzel from '@coderius/shared/components/Puzzel';
import Schrijflijnen from '@coderius/shared/components/Schrijflijnen';
import SiteLink from '@coderius/shared/components/SiteLink';
import Voorkennis from '@coderius/shared/components/Voorkennis';
import Voorspel, { Keuze, Uitleg } from '@coderius/shared/components/Voorspel';
import { Werkvormen } from '@coderius/shared/components/Werkvorm';
import MDXComponents from '@theme-original/MDXComponents';

// Maakt <Voorkennis> globaal beschikbaar in alle .md/.mdx zonder import, de
// hand-outcomponenten voor de unplugged werkvormen (docs/unplugged), en
// <Voorspel> met <Keuze> en <Uitleg> voor de voorspelvraag in elke les.
export default {
  ...MDXComponents,
  Antwoordblad,
  Handout,
  Schrijflijnen,
  SiteLink,
  Voorkennis,
  // De zoeker boven de cheatsheet (src/pages/cheatsheet.mdx).
  NaslagZoeker,
  // Een Parsons-puzzel: regels in de goede volgorde zetten (## Puzzel).
  Puzzel,
  Voorspel,
  Keuze,
  Uitleg,
  // Les-tabbladen: de remark-stap zet elke ##-sectie in een <LesTab>, en in
  // een sectie met meer ###-koppen elke ### in een <LesStap>.
  LesTabs,
  LesTab,
  LesStappen,
  LesStap,
  LesLeerdoel,
  LesVoorbeeld,
  LesVeld,
  LesDoel,
  LesHulp,
  LesReeks,
  // De docentenhandleiding: de onderdelen van een les met hun literatuur.
  Werkvormen,
};
