import { idSchema, productInputSchema, productQuerySchema } from '@bozor/shared'
import type { RateLimiter } from '../../http/rate-limit'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { AppError, NotFoundError, UnauthorizedError } from '../../errors/app-error'
import { photosUpload } from '../uploads/images'
import type { ProductsRepository } from './products.repository'
import type { ProductsService } from './products.service'

const params = z.object({ id: idSchema })

function readForm(req: Request) {
  const body = req.body as { data?: unknown } | undefined
  let data: unknown
  try {
    data = JSON.parse(String(body?.data))
  } catch {
    throw new AppError(400, 'BAD_REQUEST', 'Неверный запрос')
  }
  const files = Array.isArray(req.files) ? req.files.map((file) => file.buffer) : []
  return { input: productInputSchema.parse(data), files }
}

// Открыто всем.
export function catalogRoutes(repository: ProductsRepository, limiter: RateLimiter): Router {
  const router = Router()
  router.get('/sitemap', async (_req, res) => {
    res.json({ data: await repository.sitemap() })
  })
  router.get('/products', async (req, res) => {
    const query = productQuerySchema.parse(req.query)
    // Поиск по тексту дороже обычного списка. Запас большой: за одним адресом оператора много людей.
    await limiter.consume(`catalog:${req.ip}`, 600, 60)
    if (query.q) await limiter.consume(`search:${req.ip}`, 60, 60)
    res.json({ data: await repository.list(query) })
  })
  router.get('/products/:id', async (req, res) => {
    const id = idSchema.safeParse(req.params.id)
    const product = id.success ? await repository.find(id.data) : null
    if (!product) throw new NotFoundError()
    res.json({ data: product })
  })
  router.get('/shops/:slug', async (req, res) => {
    const shop = await repository.findShop(req.params.slug)
    if (!shop) throw new NotFoundError()
    res.json({ data: shop })
  })
  return router
}

// Только продавец (роль проверена выше) и только свои товары.
export function sellerProductRoutes(service: ProductsService, repository: ProductsRepository): Router {
  const router = Router()
  const query = z.object({ cursor: idSchema.optional() })
  const userId = (req: Request) => {
    if (!req.user) throw new UnauthorizedError()
    return req.user.id
  }
  router.get('/', async (req, res) => {
    res.json({ data: await repository.listOwn(userId(req), query.parse(req.query).cursor) })
  })
  router.get('/:id', async (req, res) => {
    const product = await repository.findOwn(userId(req), params.parse(req.params).id)
    if (!product) throw new NotFoundError()
    res.json({ data: product })
  })
  router.post('/', photosUpload, async (req, res) => {
    const { input, files } = readForm(req)
    res.status(201).json({ data: { id: await service.create(userId(req), input, files) } })
  })
  router.patch('/:id', photosUpload, async (req, res) => {
    const { input, files } = readForm(req)
    await service.update(userId(req), params.parse(req.params).id, input, files)
    res.status(204).end()
  })
  router.delete('/:id', async (req, res) => {
    await service.remove(userId(req), params.parse(req.params).id)
    res.status(204).end()
  })
  return router
}
