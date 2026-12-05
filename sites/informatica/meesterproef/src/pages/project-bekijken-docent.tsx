import { Checker } from '@coderius/checker/Checker';
import { meesterproefConfig } from '@site/src/checker/config';
import Layout from '@theme/Layout';
import type { ReactNode } from 'react';

// Verborgen docentpagina: bewust niet in de navbar. Het projectoverzicht, de
// code, vragen voor het gesprek, opmerkingen en een PDF, achter een zacht
// wachtwoord (zie packages/checker/src/algemeen.ts).
export default function ProjectBekijkenDocent(): ReactNode {
  return (
    <Layout
      title="Project bekijken — docent"
      description="Docentweergave van Project bekijken: het overzicht van een project, de code, vragen en opmerkingen, en een PDF"
    >
      <main className="container margin-vert--lg">
        <h1>Project bekijken — docent</h1>
        <p>
          Upload de projectmap van je leerling, of een zip ervan. Je ziet welke talen en bestanden
          erin zitten en hoeveel code het is. Met Code bekijken lees je de code en zet je er een
          vraag bij voor het gesprek. Schermafbeeldingen en een video staan onder Beelden van het
          project, en komen in de PDF (een video als stilstaand beeld).
        </p>
        <Checker config={meesterproefConfig} variant="docent" />
      </main>
    </Layout>
  );
}
