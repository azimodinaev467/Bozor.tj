import { idSchema, messageInputSchema, openChatSchema, ticketInputSchema, ticketStatusInputSchema, ticketStatusSchema } from '@bozor/shared'
import { Router, type Request, type RequestHandler } from 'express'
import { z } from 'zod'
import { NotFoundError, UnauthorizedError } from '../../errors/app-error'
import { readData } from '../uploads/form'
import type { UploadGate } from '../uploads/gate'
import type { ChatService } from './chat'

const listQuery = z.object({ as: z.enum(['mine', 'seller']).default('mine'), cursor: idSchema.optional() })
const cursorQuery = z.object({ cursor: idSchema.optional() })
const ticketQuery = z.object({ status: ticketStatusSchema.optional(), cursor: idSchema.optional() })

const me = (req: Request) => {
  if (!req.user) throw new UnauthorizedError()
  return req.user
}
const id = (req: Request) => {
  const parsed = idSchema.safeParse(req.params.id)
  if (!parsed.success) throw new NotFoundError()
  return parsed.data
}

export function chatRoutes(service: ChatService, gate: UploadGate, receive: RequestHandler): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    const { as, cursor } = listQuery.parse(req.query)
    res.json({ data: await service.list(me(req), as, cursor) })
  })
  router.get('/unread', async (req, res) => {
    res.json({ data: await service.unread(me(req)) })
  })
  router.get('/orders', async (req, res) => {
    res.json({ data: await service.ticketOrders(me(req)) })
  })
  router.post('/', async (req, res) => {
    res.json({ data: await service.openShop(me(req), openChatSchema.parse(req.body).orderId) })
  })
  router.post('/support', gate(), receive, async (req, res) => {
    res.status(201).json({ data: await service.createTicket(me(req), readData(req, ticketInputSchema), req) })
  })
  router.get('/:id', async (req, res) => {
    res.json({ data: await service.get(me(req), id(req)) })
  })
  router.get('/:id/messages', async (req, res) => {
    res.json({ data: await service.messages(me(req), id(req), cursorQuery.parse(req.query).cursor) })
  })
  router.post(
    '/:id/messages',
    gate((req) => service.canWrite(me(req), id(req))),
    receive,
    async (req, res) => {
      await service.send(me(req), id(req), readData(req, messageInputSchema), req)
      res.status(204).end()
    },
  )
  router.post('/:id/read', async (req, res) => {
    await service.read(me(req), id(req))
    res.status(204).end()
  })
  return router
}

// Монтируется под /admin, где роль уже проверена.
export function adminSupportRoutes(service: ChatService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    const { status, cursor } = ticketQuery.parse(req.query)
    res.json({ data: await service.tickets(status, cursor) })
  })
  router.post('/:id/status', async (req, res) => {
    await service.setStatus(me(req).id, id(req), ticketStatusInputSchema.parse(req.body).status)
    res.status(204).end()
  })
  return router
}
