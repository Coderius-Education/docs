import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { useInLesTab } from './paneel';
import { meetRuimte, pasHoogte } from './pasHoogte';

// Wat een oefenveld in een les-tabblad over zichzelf meet. De velden van python
// en algoritmes hadden hier elk een eigen, bijna gelijke kopie van, en die van
// play de eerste. Wat bij de ene hersteld werd, bleef bij de andere staan: het
// veld van algoritmes mat opnieuw als alleen zijn breedte veranderde, dat van
// python niet.

/**
 * De hoogte van de melding bij een fout, boven de code en de uitvoer. In een
 * tabblad gaat die van de editor en de uitvoer af: het veld wordt er niet hoger
 * van dan op het scherm past. Gemeten voor het beeld er staat, anders is het
 * veld een beeld lang te hoog.
 */
export function useMeldingHoogte(
  heeftMelding: boolean,
): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [hoogte, setHoogte] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: de melding komt en gaat met de fout; het effect leest alleen de ref
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return setHoogte(0);
    const meet = () => setHoogte(el.offsetHeight);
    meet();
    if (typeof ResizeObserver === 'undefined') return;
    const kijker = new ResizeObserver(meet);
    kijker.observe(el);
    return () => kijker.disconnect();
  }, [heeftMelding]);
  return [ref, hoogte];
}

/**
 * De hoogte waarop een veld in zijn tabblad past, en zijn breedte. Allebei null
 * buiten een tabblad en op een smal scherm: daar scrolt de leerling en staat de
 * uitvoer onder de code, en dan zegt de ruimte in het paneel niets over het veld.
 *
 * @param stapt Stap voor stap staat open: het veld houdt de hoogte die het had.
 * @param min lager wordt het veld niet
 */
export function useVeldMaat(
  veldRef: RefObject<HTMLElement | null>,
  { stapt, min }: { stapt: boolean; min: number },
): { veldHoogte: number | null; veldBreedte: number | null } {
  const inTab = useInLesTab();
  const [veldHoogte, setVeldHoogte] = useState<number | null>(null);
  const [veldBreedte, setVeldBreedte] = useState<number | null>(null);
  useLayoutEffect(() => {
    const veld = veldRef.current;
    const paneel = veld?.closest<HTMLElement>('[data-les-tab]');
    if (!inTab || !veld || !paneel || typeof ResizeObserver === 'undefined') return;
    const breed = window.matchMedia('(min-width: 997px)');
    const meet = () => {
      if (!breed.matches) {
        setVeldBreedte(null);
        return setVeldHoogte(null);
      }
      // Een veld in een dicht tabblad heeft geen maten.
      if (veld.clientWidth === 0) return;
      setVeldBreedte(veld.clientWidth);
      if (stapt) return;
      const ruimte = meetRuimte(veld, paneel, Number.POSITIVE_INFINITY);
      if (ruimte) setVeldHoogte(pasHoogte(ruimte, min));
    };
    meet();
    const kijker = new ResizeObserver(meet);
    kijker.observe(paneel);
    // Ook het veld zelf: zijn breedte kan veranderen zonder dat het paneel
    // hoger of lager wordt (de schuifbalk van de pagina, de lessenlijst die
    // laadt). Met een te brede meting bleven de letters gewoon, en brak een
    // regel van 95 tekens af. Kleinere letters veranderen de breedte niet.
    kijker.observe(veld);
    window.addEventListener('resize', meet);
    breed.addEventListener('change', meet);
    return () => {
      kijker.disconnect();
      window.removeEventListener('resize', meet);
      breed.removeEventListener('change', meet);
    };
  }, [inTab, stapt, min, veldRef]);
  return { veldHoogte, veldBreedte };
}

/**
 * De minste hoogte van de kolom met de uitvoer, de tip en het antwoord. Het veld
 * wordt niet lager als de leerling naar een korte tip wisselt: dan versprong
 * alles wat eronder staat. De kolom houdt de grootste hoogte die hij had, tot
 * het veld een andere maat krijgt.
 */
export function useKolomMin(
  aan: boolean,
  veldHoogte: number | null,
  veldBreedte: number | null,
): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [minst, setMinst] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: een andere maat van het veld begint opnieuw.
  useLayoutEffect(() => setMinst(0), [veldHoogte, veldBreedte]);
  useLayoutEffect(() => {
    if (!aan || veldHoogte === null) return;
    const hoogte = ref.current?.offsetHeight ?? 0;
    if (hoogte > minst) setMinst(hoogte);
  });
  return [ref, minst];
}
