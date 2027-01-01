import { Checker } from '@coderius/checker/Checker';
import { godotConfig } from '@site/src/checker/config';
import Layout from '@theme/Layout';
import type { ReactNode } from 'react';

// Verborgen docentpagina: bewust niet in de navbar. Volledige rapportage +
// opmerkingen + PDF-export achter een zacht wachtwoord (zie config.ts).
export default function NakijkenDocent(): ReactNode {
  return (
    <Layout
      title="Game checken — docent"
      description="Docentweergave van de godot-nakijker met volledige rapportage en PDF-export"
    >
      <main className="container margin-vert--lg">
        <h1>Game checken — docent</h1>
        <p>
          Upload de map van je leerling waarin project.godot staat, of een zip ervan. De map .godot,
          addons en een export tellen niet mee. Schermafbeeldingen en een video van de game staan
          onder Beelden van de game, en komen in de PDF (een video als stilstaand beeld).
        </p>
        <Checker config={godotConfig} variant="docent" />
      </main>
    </Layout>
  );
}
