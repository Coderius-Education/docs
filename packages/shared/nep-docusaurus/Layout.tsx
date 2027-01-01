import type { ReactNode } from 'react';

/** De pagina om een onderdeel heen; titel en omschrijving zijn te lezen in de test. */
export default function Layout({
  title,
  description,
  children,
}: { title?: string; description?: string; children?: ReactNode }) {
  return (
    <div data-titel={title} data-omschrijving={description}>
      {children}
    </div>
  );
}
