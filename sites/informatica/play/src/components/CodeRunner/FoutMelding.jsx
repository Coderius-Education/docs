import Gedeeld from '@coderius/shared/components/FoutMelding';
import { foutUitlegPlay } from '@coderius/shared/components/FoutMelding/uitleg';
import React from 'react';

/** Waar de uitleg van play staat (foutuitleg.js), in de vorm van het gedeelde onderdeel. */
export const UITLEG_VAN_PLAY = foutUitlegPlay();

/**
 * De melding boven een veld als het programma een fout gaf: het gedeelde
 * onderdeel (packages/shared/components/FoutMelding), met de uitleg van play.
 * De hele melding staat in de console (SpelConsole).
 *
 * @param {{ fout: ReturnType<typeof import('./foutmelding').samenvatting>, vakRef?: React.Ref<HTMLDivElement>, className?: string }} props
 */
export default function FoutMelding(props) {
  return <Gedeeld {...props} uitleg={UITLEG_VAN_PLAY} />;
}
