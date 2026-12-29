// Делал ли что-то сам человек: нажимал, печатал, прокручивал. Опрос сервера, события чата и возврат
// на вкладку шлют запросы и без него, поэтому по самому запросу этого не понять.
const FRESH_MS = 30_000

// Открытие страницы — тоже действие.
let last = Date.now()
const touch = () => {
  last = Date.now()
}
if (typeof window !== 'undefined')
  for (const action of ['pointerdown', 'keydown', 'wheel', 'touchmove'])
    window.addEventListener(action, touch, { capture: true, passive: true })

export const withoutPerson = () => Date.now() - last > FRESH_MS
