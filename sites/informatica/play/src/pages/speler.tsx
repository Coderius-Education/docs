import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

// De speler van de Online Editor: een project 'Python met play' draait hier,
// met de Pyodide, de wheels en de zandbak van deze site. De editor zet deze
// pagina in een iframe (zie components/Speler). Zonder navbar en footer: de
// hele pagina is het spel.

function Speler(): ReactNode {
  const vak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!vak.current) return;
    let opruimen: (() => void) | undefined;
    let weg = false;
    import('../components/Speler').then(({ startSpeler }) => {
      if (!weg && vak.current) opruimen = startSpeler(vak.current);
    });
    return () => {
      weg = true;
      opruimen?.();
    };
  }, []);
  return <div ref={vak} style={{ position: 'fixed', inset: 0, background: '#1a1a2e' }} />;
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
