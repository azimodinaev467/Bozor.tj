import { describe, expect, it } from 'vitest'
import { progress } from '@/lib/progress'

const here = 'http://localhost/catalog?tab=new'

describe('ожидание', () => {
  it('переход на ту же страницу и к якорю не показывает полоску', () => {
    progress.start('/catalog?tab=new', here)
    progress.start('/catalog?tab=new#top', here)
    expect(progress.snapshot()).toBe('idle')
  })

  it('полоска горит от начала перехода до прихода страницы', () => {
    progress.start('/catalog?tab=sale', here)
    expect(progress.snapshot()).toBe('page')
    progress.arrived()
    expect(progress.snapshot()).toBe('idle')
  })

  it('скелетон держит полоску и после смены адреса, кнопка полоску не зажигает', () => {
    const releaseButton = progress.hold('action')
    expect(progress.snapshot()).toBe('action')
    progress.start('/cart', here)
    const releaseSkeleton = progress.hold('page')
    progress.arrived()
    expect(progress.snapshot()).toBe('page')
    releaseSkeleton()
    expect(progress.snapshot()).toBe('action')
    releaseButton()
    expect(progress.snapshot()).toBe('idle')
  })
})
