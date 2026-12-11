export interface LinkProject {
  naam: string;
  runnerId: string;
  entry: string;
  files: Record<string, string>;
  /** Het bestand dat de editor laat zien; zonder is dat `entry`. */
  open?: string;
}
export const PREFIX: string;
export const EDITOR_TAB: string;
export const MAX_BESTANDEN: number;
export const MAX_TEKENS: number;
export function maakProjectHash(project: LinkProject): string;
export function leesProjectHash(
  hash: string,
  runners: readonly string[],
): (LinkProject & { open: string }) | null;
