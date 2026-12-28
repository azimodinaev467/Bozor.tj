'use client'

import { BusyButton } from '@/components/busy'
import { secondary, surface } from '@/lib/styles'

export type Recheck = { run: () => void; busy: boolean }

// Почему нельзя добавить товар и что с этим делать.
export function NoSubscription({ hidden, recheck }: { hidden?: boolean; recheck: Recheck }) {
  return (
    <div role="status" className={`${surface} grid gap-2 p-5`}>
      <p className="font-bold text-danger">Подписка не активна: добавить товар пока нельзя.</p>
      <p className="text-sm text-muted">
        Оплата на сайте ещё не подключена, поэтому подписку включает администратор. Когда он это сделает, появится кнопка «Добавить товар».
        {hidden && ' Ваши объявления пока скрыты от покупателей, но не удалены.'}
      </p>
      <BusyButton type="button" className={`${secondary} justify-self-start`} busy={recheck.busy} onClick={recheck.run}>
        Проверить снова
      </BusyButton>
    </div>
  )
}
