'use client'

import Link from 'next/link'
import { useState, type ComponentProps } from 'react'

// Карточек на странице много, поэтому целиком страница загружается заранее
// только когда на ссылку навели мышь или коснулись пальцем. До этого — лишь скелетон.
export function IntentLink(props: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false)
  return <Link {...props} prefetch={intent ? true : null} onPointerEnter={() => setIntent(true)} onTouchStart={() => setIntent(true)} />
}
