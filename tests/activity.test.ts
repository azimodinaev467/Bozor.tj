import { BACKGROUND_HEADER } from '@bozor/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetched = vi.fn<typeof fetch>(async () => Response.json({ data: null }))
const marked = () => new Headers(fetched.mock.lastCall?.[1]?.headers).get(BACKGROUND_HEADER)

let page: EventTarget

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  page = new EventTarget()
  vi.stubGlobal('window', page)
  vi.stubGlobal('fetch', fetched)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('запросы без участия человека', () => {
  it('помечаются фоновыми, когда человек давно ничего не делал', async () => {
    const { api } = await import('@/features/auth/api')
    // Страницу только что открыли.
    await api('/conversations/unread')
    expect(marked()).toBeNull()
    vi.advanceTimersByTime(60_000)
    await api('/conversations/unread')
    expect(marked()).toBe('1')
  })

  it.each(['pointerdown', 'keydown', 'wheel', 'touchmove'])('после действия %s запрос снова обычный', async (action) => {
    const { api } = await import('@/features/auth/api')
    vi.advanceTimersByTime(60_000)
    page.dispatchEvent(new Event(action))
    await api('/conversations/unread')
    expect(marked()).toBeNull()
  })
})
