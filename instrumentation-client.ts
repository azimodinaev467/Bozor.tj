import { progress } from '@/lib/progress'

// Next.js вызывает это в начале каждого перехода: по ссылке, из поиска, через router.push.
export const onRouterTransitionStart = (href: string) => progress.start(href)
