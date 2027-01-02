// Vertaalt de technische foutmeldingen van de verbinding met een board (en van
// leaphyInstaller.ts in de editor van robotica) naar
// leerling-vriendelijke tekst met een concrete vervolgstap. De rauwe melding
// blijft altijd zichtbaar tussen haakjes — zo gaat er nooit debug-informatie
// verloren, ook niet voor een docent die meekijkt.

interface ErrorMapping {
  test: RegExp;
  friendly: string;
}

const MAPPINGS: ErrorMapping[] = [
  {
    test: /read timeout \(wanted \d+ bytes\)|read timeout \(pattern not seen\)/,
    friendly:
      'Het board reageerde niet op tijd. Controleer de kabel en of er MicroPython op het board staat, en probeer opnieuw te verbinden.',
  },
  {
    test: /raw-paste niet ondersteund door dit board/,
    friendly:
      'Dit board ondersteunt de manier waarop wij code versturen niet. Staat er een recente MicroPython-versie op?',
  },
  {
    test: /raw-paste handshake mislukt/,
    friendly:
      'De verbinding liep vast tijdens het versturen van code. Verbreek en verbind opnieuw.',
  },
  {
    test: /board afgebroken tijdens raw-paste/,
    friendly: 'Het board onderbrak de verbinding tijdens het versturen. Controleer de kabel.',
  },
  {
    test: /einde-input niet bevestigd/,
    friendly: 'Het board reageerde niet zoals verwacht. Probeer het opnieuw.',
  },
  // Een tweede opdracht terwijl de eerste nog loopt (serial.ts, runCode en typeLine).
  {
    test: /^(?:board is bezig|not in normal REPL)$/,
    friendly: 'Het board is nog met iets anders bezig. Wacht tot dat klaar is, of klik op Stop.',
  },
  // De kabel ging eruit terwijl er iets liep (serial.ts, readLoop).
  {
    test: /^disconnected$/,
    friendly:
      'De verbinding met het board viel weg. Controleer of de kabel goed vastzit, en verbind opnieuw.',
  },
  {
    test: /^not connected$/,
    friendly: "Er is geen board verbonden. Klik eerst op 'Verbind met board'.",
  },
  {
    test: /Serieel apparaat heeft geen readable\/writable stream/,
    friendly:
      'Kon niet goed communiceren met het board. Koppel de kabel los en opnieuw aan, en probeer opnieuw te verbinden.',
  },
  // Chrome zegt bij een bezette poort niet waarom hij niet opengaat. Het is
  // bijna altijd Thonny of een tweede tabblad: één programma tegelijk.
  {
    test: /Failed to open serial port/,
    friendly:
      'Een ander programma gebruikt het board al. Sluit Thonny en elk ander tabblad met deze editor, en verbind opnieuw. Lukt het dan nog niet, trek de kabel los en steek hem er weer in.',
  },
  {
    test: /port is already open/,
    friendly:
      'De vorige verbinding met het board staat nog open. Herlaad de pagina en verbind opnieuw; je code blijft bewaard.',
  },
  {
    test: /Kon library-lijst niet ophalen|Kon .+ niet ophalen \(HTTP/,
    friendly:
      'Kon de Leaphy-library niet ophalen van GitHub. Controleer je internetverbinding en probeer het opnieuw.',
  },
];

/** De leerling sloot de poortkiezer zonder een board te kiezen: geen fout. */
export function isGeannuleerd(err: unknown): boolean {
  return (
    err instanceof Error && err.name === 'NotFoundError' && /No port selected/.test(err.message)
  );
}

export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const match = MAPPINGS.find((m) => m.test.test(raw));
  const friendly = match?.friendly ?? 'Er ging iets onverwachts mis.';
  return `${friendly} (technische info: ${raw})`;
}
