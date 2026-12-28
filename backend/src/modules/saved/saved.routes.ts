import { cartQtySchema, idSchema } from '@bozor/shared'
import { Router, type Request, type Response } from 'express'
import { NotFoundError, UnauthorizedError } from '../../errors/app-error'
import type { SavedRepository } from './saved.repository'

const userId = (req: Request) => {
  if (!req.user) throw new UnauthorizedError()
  return req.user.id
}
const productId = (req: Request) => {
  const id = idSchema.safeParse(req.params.id)
  if (!id.success) throw new NotFoundError()
  return id.data
}
const done = (res: Response) => res.status(204).end()

// Вход проверен выше, в app.ts.
export function cartRoutes(repository: SavedRepository): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await repository.cart(userId(req)) })
  })
  router.post('/:id', async (req, res) => {
    await repository.addToCart(userId(req), productId(req))
    done(res)
  })
  router.put('/:id', async (req, res) => {
    await repository.setQty(userId(req), productId(req), cartQtySchema.parse(req.body).qty)
    done(res)
  })
  router.delete('/:id', async (req, res) => {
    await repository.removeFromCart(userId(req), productId(req))
    done(res)
  })
  return router
}

export function favoriteRoutes(repository: SavedRepository): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await repository.favorites(userId(req)) })
  })
  router.put('/:id', async (req, res) => {
    await repository.addFavorite(userId(req), productId(req))
    done(res)
  })
  router.delete('/:id', async (req, res) => {
    await repository.removeFavorite(userId(req), productId(req))
    done(res)
  })
  return router
}
