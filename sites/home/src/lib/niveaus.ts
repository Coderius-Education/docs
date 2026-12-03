import { CURSUS_KLEUREN, GRIJS } from '@coderius/shared/huisstijl';
import { SITES_BY_ID, normalizeUrl, siteDir } from '@coderius/shared/sites';
import { type Activity, curriculum, werktInVan } from './Curriculum';

// Het overzicht van de niveaus op de docentenpagina (/docent/niveaus): welke
// cursus welke niveaus heeft, met een link naar de leerdoelen van elk niveau.
// Elke cursus heeft zijn eigen niveaus: Niveau 3 van Godot is iets anders dan
// Niveau 3 van Fullstack. Daarom staan ze per cursus, en niet in kolommen die
// over cursussen heen gaan. De pagina zegt niets over een klas of jaarlaag.
//
// Een leerdoel kan geleerd worden in een andere cursus: zijn `les` is dan een
// site:-link (`site:linux/docs/terminal/rechten`). Zo hoort Linux bij Niveau 3
// van Fullstack, en Python bij de niveaus van Play, Robotica en Algoritmes.
// Het overzicht toont die relatie in beide richtingen, afgeleid uit dezelfde
// bestanden: bij het niveau ("waarvan 10 uit Linux") en bij de andere cursus
// ("hoort bij Fullstack niveau 3").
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

/** Een andere cursus, met hoeveel leerdoelen van dit niveau daar geleerd worden. */
export interface AndereCursus {
  id: string;
  label: string;
  url: string;
  /** Alle leerdoelen van dit niveau met een les in die cursus: alleen + ook. */
  aantal: number;
  /** Leerdoelen die je alleen daar leert: de cursus zelf heeft er geen les voor. */
  alleen: number;
  /** Leerdoelen die de cursus zelf ook leert, met een les in die cursus erbij. */
  ook: number;
  /** De kleur van die cursus uit de huisstijl, voor zijn deel van de balk. */
  kleur: Kleur;
}

/** Een kleur in licht en in donker thema. */
export interface Kleur {
  licht: string;
  donker: string;
}

/**
 * Het eigen deel van de balk is grijs: de kleur is voor wat uit een andere
 * cursus komt, daar gaat de balk over. Grijs 500 haalt in licht thema niet
 * 3:1 tegen wit; de aantallen staan er daarom ook als tekst bij.
 */
export const EIGEN_KLEUR: Kleur = { licht: GRIJS['500'], donker: GRIJS['600'] };

/** De primary van een cursus uit de huisstijl (packages/shared/huisstijl). */
export function kleurVan(id: string): Kleur {
  const k = CURSUS_KLEUREN[id];
  if (!k) throw new Error(`De huisstijl heeft geen kleur voor ${id}`);
  return { licht: k.licht.primary, donker: k.donker.primary };
}

/** De cursussen buiten deze waar een concept geleerd wordt (uit zijn `les`). */
export function andereCursussenVan(concept: Record<string, unknown>, eigen: string): string[] {
  const lessen = Array.isArray(concept.les) ? concept.les : [concept.les];
  const ids = lessen
    .filter((l): l is string => typeof l === 'string' && l.startsWith('site:'))
    .map((l) => l.slice('site:'.length).split('/')[0])
    .filter((id) => id !== eigen);
  return [...new Set(ids)];
}

/** Heeft een concept een les in zijn eigen cursus (een doc-id, geen site:-link elders)? */
export function heeftEigenLes(concept: Record<string, unknown>, eigen: string): boolean {
  const lessen = Array.isArray(concept.les) ? concept.les : [concept.les];
  return lessen.some(
    (l) => typeof l === 'string' && (!l.startsWith('site:') || l.startsWith(`site:${eigen}/`)),
  );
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
  /** Hoeveel leerdoelen alleen in deze cursus zelf geleerd worden. */
  eigen: number;
  /** Hoeveel leerdoelen (ook) in een andere cursus geleerd worden, elk één keer. */
  elders: number;
  /** Andere cursussen waar leerdoelen van dit niveau geleerd worden. */
  anderen: AndereCursus[];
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
    niveaus: bestand.niveaus.map((id) => {
      const op = bestand.concepten.filter((c) => c[id] !== null && c[id] !== undefined);
      const telling = new Map<string, { alleen: number; ook: number }>();
      let eigen = 0;
      for (const c of op) {
        const anderen = andereCursussenVan(c, cursus.id);
        if (anderen.length === 0) eigen++;
        const soort = heeftEigenLes(c, cursus.id) ? 'ook' : 'alleen';
        for (const ander of anderen) {
          const t = telling.get(ander) ?? { alleen: 0, ook: 0 };
          t[soort]++;
          telling.set(ander, t);
        }
      }
      return {
        id,
        label: `Niveau ${id}`,
        aantal: op.length,
        tentamen: bestand.tentamen?.niveau === id,
        url: `${basis}/niveau-${id}`,
        eigen,
        elders: op.length - eigen,
        anderen: [...telling].map(([ander, { alleen, ook }]) => {
          const site = SITES_BY_ID[ander];
          if (!site)
            throw new Error(`${cursus.id}: een leerdoel wijst naar een onbekende cursus ${ander}`);
          return {
            id: ander,
            label: site.label,
            url: normalizeUrl(site.url),
            aantal: alleen + ook,
            alleen,
            ook,
            kleur: kleurVan(ander),
          };
        }),
      };
    }),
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

/** Een niveau van een andere cursus waar leerdoelen van deze cursus bij horen. */
export interface HoortBij {
  cursus: Activity;
  niveaus: Niveau[];
}

/**
 * Per cursus: bij welke niveaus van andere cursussen zijn leerdoelen horen.
 * Linux heeft geen eigen leerdoelen, maar hoort bij Fullstack niveau 3.
 */
export const hoortBij: Record<string, HoortBij[]> = {};
for (const r of cursusNiveaus) {
  for (const n of r.niveaus) {
    for (const a of n.anderen) {
      hoortBij[a.id] ??= [];
      let rij = hoortBij[a.id].find((h) => h.cursus.id === r.cursus.id);
      if (!rij) {
        rij = { cursus: r.cursus, niveaus: [] };
        hoortBij[a.id].push(rij);
      }
      rij.niveaus.push(n);
    }
  }
}

/** "Robotica niveau 1, 3 en 4" */
export function bijNaam(h: HoortBij): string {
  const ids = h.niveaus.map((n) => n.id);
  const lijst = ids.length > 1 ? `${ids.slice(0, -1).join(', ')} en ${ids.at(-1)}` : ids[0];
  return `${h.cursus.label} niveau ${lijst}`;
}

/** De naam van een cursus zonder wat er tussen haakjes staat: "Fullstack (FastAPI)" wordt "Fullstack". */
export function korteNaam(label: string): string {
  return label.replace(/\s*\([^)]*\)$/, '');
}

/** Een cursus of een deel ervan dat je voor een niveau al moet kennen. */
export interface Voorkennis {
  id: string;
  label: string;
  /** Alleen bij een deel van een cursus (VS Code voor Python): de link erheen. */
  url: string | null;
}

/**
 * De voorkennis van één niveau: de cursussen uit `requires` (bij elk niveau
 * gelijk) en het deel van een cursus waarin je werkt, als dat bij dit niveau
 * hoort. Niveau 1 van Webontwikkeling maak je in de browser, en vraagt geen
 * VS Code voor web.
 */
export function voorkennisVan(cursus: Activity, niveau: string): Voorkennis[] {
  return [
    ...cursus.requires.map((id) => ({ id, label: SITES_BY_ID[id]?.label ?? id, url: null })),
    ...werktInVan(cursus)
      .filter((w) => !w.niveaus || w.niveaus.includes(niveau))
      .map((w) => ({ id: w.site, label: w.label, url: w.url })),
  ];
}
