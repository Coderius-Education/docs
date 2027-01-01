export default function LinkItem({
  item,
}: { item: { label: string; href?: string; to?: string } }) {
  return <a href={item.href ?? item.to}>{item.label}</a>;
}
