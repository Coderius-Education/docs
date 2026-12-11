export interface LinkProject {
  naam: string;
  runnerId: string;
  entry: string;
  files: Record<string, string>;
}
export const PREFIX: string;
export const EDITOR_TAB: string;
export const MAX_BESTANDEN: number;
export const MAX_TEKENS: number;
export function maakProjectHash(project: LinkProject): string;
export function leesProjectHash(hash: string, runners: readonly string[]): LinkProject | null;
