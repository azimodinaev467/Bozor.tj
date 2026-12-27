export function Logo({ onClick }: { onClick: () => void }) {
  return (
    <button
      aria-label="Bozor.tj — главная"
      onClick={onClick}
      className="min-h-11 cursor-pointer text-[28px] leading-none font-extrabold tracking-[-0.04em] text-white sm:text-[32px]"
    >
      Bozor<span className="text-[#f6e0c0]">.tj</span>
    </button>
  )
}
