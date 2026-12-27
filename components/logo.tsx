const style = 'text-[28px] leading-none font-extrabold tracking-[-0.04em] text-white sm:text-[32px]'
const name = (
  <>
    Bozor<span className="text-[#f6e0c0]">.tj</span>
  </>
)

// Без onClick это просто надпись: её оборачивают в ссылку.
export function Logo({ onClick }: { onClick?: () => void }) {
  if (!onClick) return <span className={`flex min-h-11 items-center ${style}`}>{name}</span>
  return (
    <button aria-label="Bozor.tj — главная" onClick={onClick} className={`min-h-11 cursor-pointer ${style}`}>
      {name}
    </button>
  )
}
