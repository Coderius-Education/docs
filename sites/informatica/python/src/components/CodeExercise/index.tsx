// De gedeelde CodeExercise (@coderius/python-runner), met de opslag van deze
// cursus (het veld bewaart de code van de leerling in zijn browser) en met
// de uitleg van deze cursus: bij een fout staat er een melding boven het
// veld die naar de pagina Er gaat iets mis linkt.
import CodeExercise from '@coderius/python-runner/CodeExercise';
import type { ComponentProps } from 'react';
import { FOUT_UITLEG } from '../../data/foutuitleg';

export default function CodeExerciseVanPython(props: ComponentProps<typeof CodeExercise>) {
  return <CodeExercise {...props} site="python" foutUitleg={FOUT_UITLEG} />;
}
