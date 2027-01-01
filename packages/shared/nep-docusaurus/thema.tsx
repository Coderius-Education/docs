import type { ReactNode } from 'react';

/** Een onderdeel van het thema zelf: toont wat de wikkel eraan doorgaf. */
export default function Thema({ children, ...props }: { children?: ReactNode }) {
  return <div data-thema={JSON.stringify(props)}>{children}</div>;
}

/** De props van het thema-onderdeel in beeld. */
export function themaProps(vak: Element): Record<string, unknown> {
  return JSON.parse(vak.querySelector('[data-thema]')?.getAttribute('data-thema') ?? '{}');
}
