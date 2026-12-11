import { EDITOR_TAB } from '@coderius/shared/projectlink';
import OriginalCodeBlock from '@theme-original/CodeBlock';
import type { ComponentProps, ReactNode } from 'react';
import { LINK, editorAdres } from './adres';
import styles from './styles.module.css';

// Een python-blok dat een hele FastAPI-app is, krijgt "Open in de editor": de
// remark-stap src/editorlink/remark.ts zet het project in de metastring
// (`ide=#project=…`), en deze wikkel maakt er een link van naar de Online
// Editor, met de templates en bestanden van de les erbij. Zoals de link in
// robotica, maar naar een andere cursus: in een eigen tabblad, zodat de les
// blijft staan. Elke link opent in hetzelfde tabblad (EDITOR_TAB): staat de
// editor al open, dan opent hij het project zonder Python en FastAPI opnieuw
// te laden. Het #-deel is geen anker maar het project; de controle van de
// links slaat een fragment met = over.

type Props = ComponentProps<typeof OriginalCodeBlock> & {
  children?: ReactNode;
  metastring?: string;
};

export default function CodeBlock(props: Props): ReactNode {
  const adres = editorAdres(props.metastring);
  if (!adres) return <OriginalCodeBlock {...props} />;
  const metastring = props.metastring?.replace(LINK, '').trim() || undefined;
  // Eén element, geen fragment: naast een vraag (LesVoorbeeld) is het
  // codeblok één kolom, en de link hoort eronder, niet in een eigen kolom.
  return (
    <div className={styles.metLink}>
      <OriginalCodeBlock {...props} metastring={metastring} />
      <div className={styles.editorLink}>
        <a href={adres} target={EDITOR_TAB} data-noBrokenLinkCheck>
          Open in de editor →
        </a>
      </div>
    </div>
  );
}
