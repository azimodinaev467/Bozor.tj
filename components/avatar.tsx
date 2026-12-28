// Фото пользователя или первая буква имени.
export function Avatar({ name, src, className = 'size-9 text-base' }: { name: string; src: string | null; className?: string }) {
  if (src) return <img src={src} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-brand font-bold text-white ${className}`}>
      {[...name.trim()][0]?.toUpperCase()}
    </span>
  )
}
