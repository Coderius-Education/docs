import type { ReactNode } from 'react';

/** Toont alleen wat erin zit: MDXContent, Head, en de onderdelen van het thema waar een wikkel omheen zit. */
export default function Door({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
