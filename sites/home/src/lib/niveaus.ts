import { normalizeUrl, siteDir } from '@coderius/shared/sites';
import { type Activity, curriculum } from './Curriculum';

// Het overzicht van de niveaus op de docentenpagina (/docent/niveaus): welke
// cursus welke niveaus heeft, met een link naar de leerdoelen van elk niveau.
// Elke cursus heeft zijn eigen niveaus: Niveau 3 van Godot is iets anders dan
// Niveau 3 van Fullstack. Daarom staan ze per cursus, en niet in kolommen die
// over cursussen heen gaan. De pagina zegt niets over een klas of jaarlaag.
//
// De gegevens komen bij het bouwen uit src/leerdoelen.json van elke cursus,
// hetzelfde bestand waar de cursussite zijn pagina's /leerdoelen/… van maakt.
// Verandert er een, dan bouwt CI de homepage ook (LEERDOELEN in
// packages/shared/wijzigingen.js).

interface Bestand {
  niveaus: string[];
  tentamen?: { niveau: string };
  concepten: Record<string, unknown>[];
}

const BESTANDEN = import.meta.glob<Bestand>('../../../*/*/src/leerdoelen.json', {
  eager: true,
  import: 'default',
});

/** Het bestand van een cursus, via de map uit de registry. */
function bestandVan(id: string): Bestand | undefined {
  const map = siteDir(id).replace(/^sites\//, '');
  return BESTANDEN[`../../../${map}/src/leerdoelen.json`];
}

export interface Niveau {
  id: string;
  /** Zoals de cursussite hem noemt (packages/shared/leerdoelen/niveaus.json). */
  label: string;
  /** Hoeveel leerdoelen op dit niveau horen. */
  aantal: number;
  /** Sluit de cursus dit niveau af met een tentamen in plaats van een project? */
  tentamen: boolean;
  url: string;
}

export interface CursusNiveaus {
  cursus: Activity;
  niveaus: Niveau[];
  /** Het overzicht van de leerdoelen op de cursussite. */
  overzicht: string;
  /** De pagina die de niveaus naast elkaar zet; alleen bij meer dan één project. */
  vergelijken: string | null;
}

export function niveausVan(cursus: Activity, bestand: Bestand): CursusNiveaus {
  const basis = `${normalizeUrl(cursus.link)}/leerdoelen`;
  return {
    cursus,
    niveaus: bestand.niveaus.map((id) => ({
      id,
      label: `Niveau ${id}`,
      aantal: bestand.concepten.filter((c) => c[id] !== null && c[id] !== undefined).length,
      tentamen: bestand.tentamen?.niveau === id,
      url: `${basis}/niveau-${id}`,
    })),
    overzicht: basis,
    // Zoals de cursussite (routes in plugins/leerdoelen.js): de vergelijking
    // zet projecten naast elkaar, dus een niveau met een tentamen telt niet mee.
    // Algoritmes (niveau 1 en het tentamen) heeft er geen.
    vergelijken:
      bestand.niveaus.filter((id) => id !== bestand.tentamen?.niveau).length > 1
        ? `${basis}/vergelijken`
        : null,
  };
}

const cursussen = curriculum.filter((c) => c.id !== 'ide');

/** De cursussen met leerdoelen, in de volgorde van het curriculum. */
export const cursusNiveaus: CursusNiveaus[] = cursussen.flatMap((c) => {
  const bestand = bestandVan(c.id);
  return bestand ? [niveausVan(c, bestand)] : [];
});

/** De cursussen die (nog) geen leerdoelen hebben. */
export const zonderLeerdoelen: Activity[] = cursussen.filter((c) => !bestandVan(c.id));
