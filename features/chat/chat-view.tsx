import { Icon } from '@/components/icon'
import { primary, field, surface } from '@/lib/styles'
import { useStore } from '@/features/demo/store'

export function ChatView({ asSeller }: { asSeller: boolean }) {
  const { activeShop, setActiveShop, draft, setDraft, messages, send } = useStore()
  return (
    <div className={`${surface} grid min-h-[420px] overflow-hidden sm:grid-cols-[220px_1fr]`}>
      <div className="border-b border-line p-3 sm:border-r sm:border-b-0">
        <p className="px-2 py-2 text-sm font-bold">Переписка</p>
        {(asSeller ? ['Sound Lab'] : Object.keys(messages)).map((shop) => (
          <button
            key={shop}
            onClick={() => setActiveShop(shop)}
            aria-pressed={activeShop === shop}
            className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-sm ${activeShop === shop ? 'bg-soft font-bold text-accent' : ''}`}
          >
            <Icon name="chat" size={18} />
            {asSeller ? 'Диалог с покупателем' : shop}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-col p-4 sm:p-6">
        <h3 className="border-b border-line pb-3 font-bold">{asSeller ? 'Покупатель' : activeShop}</h3>
        <div aria-live="polite" className="flex flex-1 flex-col gap-3 py-5">
          {(messages[activeShop] || []).map((m, i) => (
            <p
              key={i}
              className={`max-w-[85%] break-words rounded-2xl px-4 py-2 text-sm ${m.mine === !asSeller ? 'self-end bg-brand text-white' : 'self-start bg-soft'}`}
            >
              {m.body}
            </p>
          ))}
        </div>
        <form onSubmit={(e) => send(e, !asSeller)} className="flex flex-wrap gap-2">
          <input
            className={`${field} min-w-36 flex-1`}
            aria-label="Сообщение"
            placeholder="Ваше сообщение"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className={primary}>Отправить</button>
        </form>
      </div>
    </div>
  )
}
