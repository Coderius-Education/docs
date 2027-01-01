import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { VAK_STIJL } from '../components/Speler/protocol';

// De speler van de Online Editor: een project 'Python met play' draait hier,
// met de Pyodide, de wheels en de zandbak van deze site. De editor zet deze
// pagina in een iframe (zie components/Speler). Zonder navbar en footer: de
// hele pagina is het spel.

function Speler(): ReactNode {
  const vak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!vak.current) return;
    // Niets eronder dat kan scrollen, ook niet als hier een andere pagina van
    // play onder ligt (zie VAK_STIJL).
    const overloop = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    let opruimen: (() => void) | undefined;
    let weg = false;
    import('../components/Speler').then(({ startSpeler }) => {
      if (!weg && vak.current) opruimen = startSpeler(vak.current);
    });
    return () => {
      weg = true;
      opruimen?.();
      document.documentElement.style.overflow = overloop;
    };
  }, []);
  return <div ref={vak} style={VAK_STIJL} />;
}

export default function SpelerPagina(): ReactNode {
  return (
    <>
      <Head>
        <title>Speler</title>
        <meta name="robots" content="noindex" />
      </Head>
      <BrowserOnly>{() => <Speler />}</BrowserOnly>
    </>
  );
}
