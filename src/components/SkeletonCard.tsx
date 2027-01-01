export function SkeletonCard({ items }: { items: string[] }) {
  return (
    <section className="skeleton" aria-label="뼈대">
      <h2>이 순서로 말하기</h2>
      <ol>
        {items.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </section>
  )
}
