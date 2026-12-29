import {
  cancelSchema,
  checkoutInputSchema,
  complaintInputSchema,
  decisionSchema,
  deliverByQrSchema,
  deliveryInputSchema,
  idSchema,
  reviewInputSchema,
} from '@bozor/shared'
import { Router, type Request, type RequestHandler } from 'express'
import { z } from 'zod'
import { NotFoundError, UnauthorizedError } from '../../errors/app-error'
import type { ReviewsService } from '../reviews/reviews'
import { readData } from '../uploads/form'
import type { UploadGate } from '../uploads/gate'
import type { ComplaintsService } from './complaints'
import type { OrdersService } from './orders.service'

const query = z.object({ cursor: idSchema.optional() })
const userId = (req: Request) => {
  if (!req.user) throw new UnauthorizedError()
  return req.user.id
}
const id = (req: Request) => {
  const parsed = idSchema.safeParse(req.params.id)
  if (!parsed.success) throw new NotFoundError()
  return parsed.data
}

// Покупатель: только свои платежи и заказы (id пользователя из сессии).
export function checkoutRoutes(service: OrdersService, testPayments: boolean): Router {
  const router = Router()
  router.get('/preview', async (req, res) => {
    res.json({ data: await service.preview(userId(req)) })
  })
  router.post('/', async (req, res) => {
    res.status(201).json({ data: await service.createCheckout(userId(req), checkoutInputSchema.parse(req.body), req.ip ?? 'unknown') })
  })
  router.get('/:id', async (req, res) => {
    res.json({ data: await service.payment(userId(req), id(req)) })
  })
  // Кнопки тестовой оплаты. В production этих адресов нет.
  if (testPayments) {
    router.post('/:id/test-pay', async (req, res) => {
      res.json({ data: await service.testPay(userId(req), id(req), 'succeeded') })
    })
    router.post('/:id/test-fail', async (req, res) => {
      res.json({ data: await service.testPay(userId(req), id(req), 'failed') })
    })
  }
  return router
}

export function orderRoutes(
  service: OrdersService,
  complaints: ComplaintsService,
  reviews: ReviewsService,
  gate: UploadGate,
  receive: RequestHandler,
  receiveEvidence: RequestHandler,
): Router {
  const router = Router()
  const itemId = (value: unknown) => {
    const item = idSchema.safeParse(value)
    if (!item.success) throw new NotFoundError()
    return item.data
  }
  const ofOrder = gate({ allow: (req) => complaints.canAttach(userId(req), id(req)), essential: true })
  const ofItem = gate({ allow: (req) => reviews.canAttach(userId(req), id(req), itemId(req.params.itemId)) })
  router.get('/', async (req, res) => {
    res.json({ data: await service.buyerOrders(userId(req), query.parse(req.query).cursor) })
  })
  router.get('/:id', async (req, res) => {
    res.json({ data: await service.buyerOrder(userId(req), id(req)) })
  })
  router.get('/:id/qr', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json({ data: await service.qr(userId(req), id(req)) })
  })
  router.post('/:id/not-received', async (req, res) => {
    await complaints.notReceived(userId(req), id(req))
    res.status(204).end()
  })
  router.post('/:id/complaint', ofOrder, receiveEvidence, async (req, res) => {
    await complaints.problem(userId(req), id(req), readData(req, complaintInputSchema), req)
    res.status(204).end()
  })
  router.post('/:id/items/:itemId/review', ofItem, receive, async (req, res) => {
    await reviews.create(userId(req), id(req), itemId(req.params.itemId), readData(req, reviewInputSchema), req)
    res.status(204).end()
  })
  router.post('/:id/cancel', async (req, res) => {
    await service.cancelByBuyer(userId(req), id(req))
    res.status(204).end()
  })
  return router
}

// Продавец (роль проверена выше): только заказы своего магазина.
export function sellerOrderRoutes(service: OrdersService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.sellerOrders(userId(req), query.parse(req.query).cursor) })
  })
  router.post('/scan', async (req, res) => {
    res.json({ data: await service.deliverByQr(userId(req), deliverByQrSchema.parse(req.body).token) })
  })
  router.post('/:id/confirm', async (req, res) => {
    await service.confirm(userId(req), id(req))
    res.status(204).end()
  })
  router.post('/:id/cancel', async (req, res) => {
    await service.cancelBySeller(userId(req), id(req), cancelSchema.parse(req.body).reason)
    res.status(204).end()
  })
  router.post('/:id/arrived', async (req, res) => {
    await service.arrived(userId(req), id(req))
    res.status(204).end()
  })
  return router
}

// Администратор (роль проверена выше).
export function adminOrderRoutes(service: OrdersService): Router {
  const router = Router()
  const search = query.extend({ id: idSchema.optional() })
  router.get('/', async (req, res) => {
    const { cursor, id: number } = search.parse(req.query)
    res.json({ data: await service.adminOrders(cursor, number) })
  })
  router.post('/:id/delivered', async (req, res) => {
    await service.deliverByAdmin(userId(req), id(req), cancelSchema.parse(req.body).reason)
    res.status(204).end()
  })
  return router
}

export function adminComplaintRoutes(service: ComplaintsService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.list(query.parse(req.query).cursor) })
  })
  router.post('/:id/decide', async (req, res) => {
    await service.decide(userId(req), id(req), decisionSchema.parse(req.body))
    res.status(204).end()
  })
  return router
}

export function sellerDeliveryRoutes(service: OrdersService): Router {
  const router = Router()
  router.get('/', async (req, res) => {
    res.json({ data: await service.deliverySettings(userId(req)) })
  })
  router.put('/', async (req, res) => {
    await service.saveDelivery(userId(req), deliveryInputSchema.parse(req.body))
    res.status(204).end()
  })
  return router
}
