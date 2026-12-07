import NaslagZoeker from '@coderius/shared/components/NaslagZoeker';
import SiteLink from '@coderius/shared/components/SiteLink';
import Voorkennis from '@coderius/shared/components/Voorkennis';
import MDXComponents from '@theme-original/MDXComponents';

// Maakt <Voorkennis> globaal beschikbaar in alle .md/.mdx zonder import.
export default {
  ...MDXComponents,
  // De zoeker boven de cheatsheet (src/pages/cheatsheet.md).
  NaslagZoeker,
  SiteLink,
  Voorkennis,
};
