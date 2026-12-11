import type { RunnerId } from '../runners/types';

export interface Project {
  id: string;
  name: string;
  runnerId: RunnerId;
  entry: string;
  // Pad -> inhoud. Mappen zitten impliciet in de paden ('src/utils.py').
  files: Record<string, string>;
  // Expliciet aangemaakte (nog) lege mappen.
  folders: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  runnerId: RunnerId;
  updatedAt: number;
}

// Bestanden die een startproject pas ophaalt als je hem kiest: te groot voor
// de bundel van de editor (een dataset van een megabyte, een lettertype).
export interface TemplateBron {
  // Map onder de baseUrl van de site, zonder slash ervoor of erachter.
  map: string;
  // Paden binnen die map; ze komen onder dezelfde naam in het project.
  paden: string[];
}

export interface ProjectTemplate {
  id: string;
  runnerId: RunnerId;
  name: string;
  description: string;
  entry: string;
  files: Record<string, string>;
  bron?: TemplateBron;
}
