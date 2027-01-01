import Link from '@docusaurus/Link';
import type { ReactNode } from 'react';
import { routeUrl } from '../../sites';
import { useAndereSite } from './doelsite';

/**
 * Alleen voor TSX/JSX-componenten. In lestekst (md/mdx) schrijf je een link als
 * [tekst](site:editor/git/vscode); zie stijlgids §12 en plugins/site-links.js.
 *
 * Inline link naar een pagina op een andere cursussite, opgebouwd uit de
 * gedeelde registry. Waar <Voorkennis> terugblikt (een inklapbaar blok met wat
 * je al gehad hebt), wijst SiteLink vooruit in lopende tekst: "zet je project
 * in git — zie <SiteLink site="editor" to="/git/vscode/">Git in VS Code</SiteLink>".
 *
 * De registry is de enige bron van waarheid voor cursus-URL's (stijlgids §12);
 * dit component bestaat zodat een vooruitwijzing geen hardcoded
 * *.coderius.nl-URL nodig heeft. `packages/shared/sitelink.test.ts` controleert
 * monorepo-breed dat elk doelpad echt bestaat.
 */
export default function SiteLink({
  site,
  to,
  children,
}: {
  /** Registry-id van de cursus (bv. 'editor'). Weglaten = huidige cursus. */
  site?: string;
  /** Pad binnen die cursus, bv. '/git/vscode/'. */
  to: string;
  children: ReactNode;
}): ReactNode {
  const andere = useAndereSite(site);

  if (andere) {
    return (
      <a href={routeUrl(andere.id, to)} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }

  return <Link to={to}>{children}</Link>;
}
