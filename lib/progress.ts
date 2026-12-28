// Чего сейчас ждёт посетитель. По этому рисуются полоска сверху и «Медленный интернет».
export type Waiting = 'idle' | 'page' | 'action'
type Kind = Exclude<Waiting, 'idle'>

const holds: Record<Kind, number> = { page: 0, action: 0 }
let moving = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
const address = (url: URL) => url.pathname + url.search

export const progress = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  // Переход на эту же страницу или только к якорю ничего не меняет, ждать нечего.
  start(href: string, from: string = window.location.href) {
    if (address(new URL(href, from)) === address(new URL(from))) return
    moving = true
    emit()
  },
  arrived() {
    if (!moving) return
    moving = false
    emit()
  },
  hold(kind: Kind) {
    holds[kind] += 1
    emit()
    return () => {
      holds[kind] -= 1
      emit()
    }
  },
  snapshot(): Waiting {
    if (moving || holds.page > 0) return 'page'
    return holds.action > 0 ? 'action' : 'idle'
  },
}
