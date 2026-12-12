// De sneltoetsen van elke editor, voor het venster Letters en sneltoetsen.
// Alleen wat die editor echt doet: de tests leggen elke lijst naast de
// toetsen van de editor zelf.
//
// Een toets schrijf je zoals CodeMirror: `Mod` is Ctrl, op een Mac Cmd.

export interface Sneltoets {
  /** Elk een combinatie ('Mod+/'); twee betekent "of". */
  toetsen: string[];
  /** De toetsen na elkaar in plaats van "of" (Esc, dan Tab). */
  na?: boolean;
  /** Andere toetsen op een Mac. */
  mac?: string[];
  wat: string;
}

const UITVOEREN: Sneltoets = { toetsen: ['Mod+Enter'], wat: 'Je code uitvoeren' };

const BEWERKEN: Sneltoets[] = [
  {
    toetsen: ['Tab', 'Shift+Tab'],
    wat: 'Inspringen, of de inspringing weghalen (ook bij een selectie)',
  },
  { toetsen: ['Mod+/'], wat: 'De regel aan of uit als commentaar (ook bij een selectie)' },
  { toetsen: ['Alt+↑', 'Alt+↓'], wat: 'De regel een plek omhoog of omlaag' },
  { toetsen: ['Shift+Alt+↑', 'Shift+Alt+↓'], wat: 'De regel kopiëren, erboven of eronder' },
  {
    toetsen: ['Mod+Z', 'Mod+Y'],
    mac: ['Mod+Z', 'Mod+Shift+Z'],
    wat: 'Ongedaan maken, of toch weer doen',
  },
];

const ZOEKEN: Sneltoets[] = [
  { toetsen: ['Mod+F'], wat: 'Zoeken (en vervangen) in de code' },
  { toetsen: ['Mod+D'], wat: 'Het volgende gelijke woord erbij selecteren' },
  { toetsen: ['Ctrl+Space'], wat: 'Aanvullen: een lijst met namen die passen' },
];

const UIT_DE_EDITOR: Sneltoets = {
  toetsen: ['Esc', 'Tab'],
  na: true,
  wat: 'Uit de editor, naar de knop erna',
};

/** De Python-editor van de oefenvelden (python, algoritmes). */
export const SNELTOETSEN_PYTHON: Sneltoets[] = [UITVOEREN, ...BEWERKEN, UIT_DE_EDITOR];

/** Een editor met CodeMirror (web, play, robotica). */
export function sneltoetsenCodeMirror(opties: {
  /** Wat Ctrl+Enter doet, of niets. */
  uitvoeren?: string;
  /** Wat Ctrl+S doet, of niets. */
  bewaren?: string;
}): Sneltoets[] {
  return [
    ...(opties.uitvoeren ? [{ toetsen: ['Mod+Enter'], wat: opties.uitvoeren }] : []),
    ...(opties.bewaren ? [{ toetsen: ['Mod+S'], wat: opties.bewaren }] : []),
    ...BEWERKEN,
    ...ZOEKEN,
    UIT_DE_EDITOR,
  ];
}

/** De Online Editor (Monaco). */
export const SNELTOETSEN_MONACO: Sneltoets[] = [
  { toetsen: ['Mod+Enter'], wat: 'Het project uitvoeren' },
  { toetsen: ['Mod+S'], wat: 'Het project nu bewaren' },
  ...BEWERKEN,
  ...ZOEKEN,
  { toetsen: ['F1'], wat: 'Alle opdrachten van de editor, met hun toetsen' },
  {
    toetsen: ['Ctrl+M'],
    mac: ['Ctrl+Shift+M'],
    wat: 'Tab gaat naar de knop erna in plaats van in te springen (nog eens: terug)',
  },
];

/** De naam van een toets zoals hij op het toetsenbord staat. */
export function toetsNaam(toets: string, mac: boolean): string {
  if (toets === 'Mod') return mac ? 'Cmd' : 'Ctrl';
  if (toets === 'Alt') return mac ? 'Option' : 'Alt';
  if (toets === 'Space') return 'Spatie';
  return toets;
}

/** De delen van een combinatie: 'Shift+Alt+↑' wordt ['Shift', 'Alt', '↑']. */
export function delen(combinatie: string, mac: boolean): string[] {
  // Een + als toets zelf ('Mod++') blijft heel.
  return combinatie
    .split(/\+(?!$)/)
    .filter(Boolean)
    .map((t) => toetsNaam(t, mac));
}

export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    '';
  return /mac|iphone|ipad/i.test(platform);
}
