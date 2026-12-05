import { Checker } from '@coderius/checker/Checker';
import { meesterproefConfig } from '@site/src/checker/config';
import Layout from '@theme/Layout';
import type { ReactNode } from 'react';

// Verborgen docentpagina: bewust niet in de navbar. Het projectoverzicht, de
// code, vragen voor het gesprek, opmerkingen en een PDF, achter een zacht
// wachtwoord (zie packages/checker/src/algemeen.ts).
export default function ProjectCheckenDocent(): ReactNode {
  return (
    <Layout
      title="Project checken — docent"
      description="Docentweergave van Project checken: het overzicht van een project, de code, vragen en opmerkingen, en een PDF"
    >
      <main className="container margin-vert--lg">
        <h1>Project checken — docent</h1>
        <p>
          Upload de projectmap van je leerling, of een zip ervan. Je ziet wat erin zit, leest de
          code, zet er vragen bij voor het gesprek en bewaart je opmerkingen als PDF.
        </p>
        <Checker config={meesterproefConfig} variant="docent" />
      </main>
    </Layout>
  );
}
