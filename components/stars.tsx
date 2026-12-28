export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`Оценка ${rating} из 5`} className="text-lg leading-none tracking-wider text-brand">
      {'★'.repeat(Math.round(rating))}
      {'☆'.repeat(5 - Math.round(rating))}
    </span>
  )
}
