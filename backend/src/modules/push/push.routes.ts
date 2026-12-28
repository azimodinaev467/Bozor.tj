import { pushSubscriptionSchema } from '@bozor/shared'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { AppError, UnauthorizedError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { PushRepository } from './push.repository'
import type { PushSender } from './push.sender'

const userId = (req: Request) => {
  if (!req.user) throw new UnauthorizedError()
  return req.user.id
}

export function pushRoutes(deps: { repository: PushRepository; sender: PushSender | null; limiter: RateLimiter }): Router {
  const { repository, sender, limiter } = deps
  const router = Router()
  router.get('/key', (_req, res) => {
    res.json({ data: { key: sender?.publicKey ?? null } })
  })
  router.put('/', async (req, res) => {
    await repository.save(userId(req), pushSubscriptionSchema.parse(req.body))
    res.status(204).end()
  })
  router.delete('/', async (req, res) => {
    await repository.remove(userId(req), z.object({ endpoint: z.string().max(1000) }).parse(req.body).endpoint)
    res.status(204).end()
  })
  router.post('/test', async (req, res) => {
    const id = userId(req)
    await limiter.consume(`push-test:${id}`, 5, 60)
    if (!sender) throw new AppError(503, 'NO_PUSH', 'Уведомления на этом сервере не настроены')
    const message = { title: 'Bozor.tj', body: 'Проверка: уведомления работают', url: '/profile/notifications' }
    const results = await Promise.all(
      (await repository.of(id)).map((target) =>
        sender.send(target, message).then(
          async (result) => {
            if (result === 'gone') await repository.drop(target.endpoint)
            return result
          },
          () => 'failed' as const,
        ),
      ),
    )
    if (!results.includes('sent')) throw new AppError(502, 'PUSH_FAILED', 'Не удалось отправить. Выключите уведомления и включите снова')
    res.status(204).end()
  })
  return router
}
