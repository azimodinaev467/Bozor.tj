import { primary, secondary, field, surface } from '@/lib/styles'
import { useStore } from '@/features/demo/store'

export function PanelLogin() {
  const { panel, navigate, setSection, setAuthed, admin } = useStore()
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setAuthed((a) => ({ ...a, [panel]: true }))
          setSection('Обзор')
        }}
        className={`${surface} grid w-full max-w-md gap-4 p-6 sm:p-8`}
      >
        <div className="text-3xl font-extrabold tracking-tight text-accent">
          Bozor<span className="text-caramel">.tj</span>
        </div>
        <h1 className="text-2xl font-extrabold">{admin ? 'Вход для администратора' : 'Вход для продавца'}</h1>
        <p className="text-sm text-muted">Демо-вход: подойдут любые данные, реальная проверка не выполняется.</p>
        <label className="grid gap-1 text-sm font-semibold">
          Электронная почта
          <input type="email" className={field} defaultValue={admin ? 'admin@bozor.tj' : 'shop@bozor.tj'} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Пароль
          <input type="password" className={field} minLength={4} defaultValue="demo1234" required />
        </label>
        <button className={primary}>Войти</button>
        <button type="button" className={secondary} onClick={() => navigate('/')}>
          На сайт
        </button>
      </form>
    </div>
  )
}
