export const ankers = new Set<string>();

export default function useBrokenLinks() {
  return { collectAnchor: (id: string) => void ankers.add(id), collectLink: () => {} };
}
