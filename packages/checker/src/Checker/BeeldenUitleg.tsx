import type { ReactNode } from 'react';
import { MAX_VIDEO_FILE_SIZE } from '../readFiles';

// De uitleg over beelden op een uploadpagina (issue 239): wat ze laten zien,
// hoe je ze maakt, waar ze heen moeten. Eén tekst voor elke nakijker, zodat de
// regel van `beelden.ts` overal hetzelfde wordt uitgelegd; `BeeldenUitleg.test.tsx`
// legt de tekst naast die regel. De kop (`## Beelden van je …`) staat in de
// pagina zelf, zodat hij in de inhoudsopgave staat.
//
// Wat een doorloop als leerling vond (november 2026), en hier vastligt: of het
// moet, wat er op de beelden kan staan, dat Windows-toets + PrtScn het hele
// scherm neemt, de stappen van het Knipprogramma, dat een video van een
// telefoon niet altijd afspeelt, dat een zip opnieuw moet, en dat een naam
// alleen telt met een spatie na het woord.

interface Props {
  /** Wat de leerling laat zien: "dat je game draait". */
  wat: string;
  /** Wat er op de beelden kan staan: "het menu, een level, …". */
  voorbeelden: string;
  /** Het werk, als lijdend voorwerp: "je game", "je website". */
  werk: string;
  /** Wanneer de leerling ze maakt; standaard "{werk} draait". */
  terwijl?: string;
  /** Wat hij opneemt; standaard "het venster van {werk}" (web: het browservenster). */
  venster?: string;
  /** Het bestand waaraan je de projectmap herkent: "project.godot". */
  bestand: string;
  /** Een andere omschrijving van dat bestand: "je .py-bestand" (play heeft geen vaste naam). */
  bestandTekst?: string;
  /** De kop van de strip in de nakijker: "Beelden van de game". */
  kop: string;
  /** Wat een ander plaatje in het project is: "een sprite van je game". */
  plaatje: string;
  /** Is elke video een opname (Godot, robotica), of alleen in de map screenshots? */
  videoAltijd?: boolean;
  /** Wat er voor deze cursus nog bij hoort (Godot: de .gdignore). */
  children?: ReactNode;
}

export function BeeldenUitleg({
  wat,
  voorbeelden,
  werk,
  terwijl,
  venster,
  bestand,
  bestandTekst,
  kop,
  plaatje,
  videoAltijd = false,
  children,
}: Props) {
  const mb = MAX_VIDEO_FILE_SIZE / (1024 * 1024);
  return (
    <>
      <p>
        Met een paar schermafbeeldingen of een korte video laat je zien {wat}. Dat hoeft niet,
        tenzij je docent erom vraagt. Laat bijvoorbeeld zien: {voorbeelden}.
      </p>
      <p>Maak ze terwijl {terwijl ?? `${werk} draait`}:</p>
      <ul>
        <li>
          Schermafbeelding op Windows: druk op Windows-toets + PrtScn (op een laptop soms met Fn
          erbij). Windows bewaart het hele scherm in de map Afbeeldingen, in de map voor
          schermafbeeldingen daarin. Zet dus eerst andere vensters, zoals een chat, aan de kant.
        </li>
        <li>Schermafbeelding op macOS: druk op Cmd + Shift + 3. Hij komt op je bureaublad.</li>
        <li>
          Video op Windows 11: open het Knipprogramma, zet het op opnemen (het icoon van een
          filmcamera), klik op Nieuw, sleep een rechthoek om {venster ?? `het venster van ${werk}`}{' '}
          en klik op Start. Staat de video na het stoppen niet vanzelf in Video's, bewaar hem dan
          met Ctrl + S. Op Windows 10 werkt Windows-toets + Alt + R (de Xbox Game Bar), als je
          school die toestaat; de video komt dan in Video's, in de map Captures.
        </li>
        <li>
          Video op macOS: druk op Cmd + Shift + 5, kies Neem volledig scherm op en klik op Neem op.
          Stoppen doe je met de knop in de menubalk. De video komt op je bureaublad.
        </li>
      </ul>
      <p>
        Een halve minuut video is genoeg: een video mag hooguit {mb} MB zijn. De programma's
        hierboven maken een video die de nakijker leest (MP4, MOV of WebM). Een video van een
        telefoon speelt niet altijd af: neem {werk} liever op met de computer.
      </p>
      <p>Zet ze daarna in je project:</p>
      <ol>
        <li>
          Maak in je projectmap (de map met {bestandTekst ?? <code>{bestand}</code>}) een map{' '}
          <code>screenshots</code>.
        </li>
        <li>Kopieer je schermafbeeldingen en je video naar die map.</li>
        <li>
          Upload je projectmap zoals hierboven. Lever je een zip in, maak die dan opnieuw, zodat de
          map <code>screenshots</code> erin zit.
        </li>
      </ol>
      <p>
        Na het uploaden zie je ze onder {kop}, zoals je docent ze ziet. Kan je docent een video niet
        afspelen, dan staat dat erbij.
      </p>
      <p>
        Staat een schermafbeelding ergens anders in je projectmap, dan telt hij alleen als zijn naam
        begint met <code>Schermafbeelding</code>, <code>Schermafdruk</code> of{' '}
        <code>Screenshot</code> en daarna een spatie, zoals Windows en macOS hem noemen. Een ander
        plaatje in je project is {plaatje}.
        {!videoAltijd && (
          <>
            {' '}
            Een video telt buiten de map <code>screenshots</code> alleen als zijn naam begint met{' '}
            <code>Schermopname</code> en daarna een spatie: een andere video is van {werk} zelf.
          </>
        )}
      </p>
      {children}
    </>
  );
}
