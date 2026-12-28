import { describe, expect, it } from 'vitest'
import { fitWithin, shrinkPhoto } from '@/lib/image'

describe('уменьшение фото перед отправкой', () => {
  it('большое фото вписывается в 1600px с теми же пропорциями', () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(8000, 1000)).toEqual({ width: 1600, height: 200 })
  })

  it('маленькое фото не растягивается', () => {
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 })
  })

  it('небольшой файл уходит как есть', async () => {
    const file = new File([new Uint8Array(1000)], 'a.png', { type: 'image/png' })
    expect(await shrinkPhoto(file)).toBe(file)
  })
})
