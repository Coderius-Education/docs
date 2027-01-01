import type { ReactNode } from 'react';

// Een link binnen de cursus. `data-link` zegt dat Docusaurus hem maakte: een
// kale <a> krijgt de baseUrl niet, en is binnen een cursus een fout.
export default function Link({
  to,
  href,
  autoAddBaseUrl,
  children,
  ...rest
}: {
  to?: string;
  href?: string;
  autoAddBaseUrl?: boolean;
  children?: ReactNode;
}) {
  return (
    <a href={to ?? href} data-link="" {...rest}>
      {children}
    </a>
  );
}
