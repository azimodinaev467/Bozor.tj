import {
  CONFIRM_HOURS,
  DELIVERY_DAYS,
  RESERVE_MINUTES,
  UNPAID_PER_DAY,
  type AdminOrder,
  type BuyerOrder,
  type CheckoutInput,
  type CheckoutPreview,
  type DeliveryInput,
  type Payment,
  type Qr,
  type SellerOrder,
} from '@bozor/shared'
import type pg from 'pg'
import type { Logger } from 'pino'
import { withTransaction } from '../../db/pool'
import { AppError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { PaymentEvent, PaymentProvider } from '../payments/payment.provider'
import {
  cartLines,
  deliveryOptions,
  history,
  notify,
  orderRows,
  returnStock,
  takeStock,
  type Line,
  type OrderRow,
  type OrdersRepository,
} from './orders.repository'
import type { Receipts } from './receipts'
import { recordSale } from '../money/money'
import { toMedia } from '../uploads/media'

// Деньги считаются в дирамах (целых), чтобы не накапливать ошибки дробей.
const toCents = (value: string | number) => Math.round(Number(value) * 100)
const money = (cents: number) => (cents / 100).toFixed(2)
const iso = (date: Date | null) => date?.toISOString() ?? null

const AUTO_UNCONFIRMED = 'Магазин не подтвердил заказ вовремя'
const AUTO_UNDELIVERED = 'Заказ не доставлен вовремя'
const NOT_PAID = 'Не оплачен'
const NO_STOCK = 'Оплата пришла после окончания резерва, а товара уже нет'

const badQr = () => new AppError(422, 'BAD_QR', 'Этот QR не от вашего заказа')
const expiredQr = () => new AppError(422, 'QR_EXPIRED', 'QR устарел. Попросите покупателя показать новый')
const assertShopOpen = (order: OrderRow) => {
  if (order.shopBlocked) throw new AppError(403, 'SHOP_BLOCKED', 'Магазин заблокирован администратором')
}
const wrongState = (message: string) => new AppError(409, 'WRONG_STATE', message)
const outOfStock = (line: Line) =>
  new AppError(409, 'OUT_OF_STOCK', line.stock ? `«${line.title}»: в наличии только ${line.stock}` : `«${line.title}» закончился`)

const short = (line: Line) => line.stock !== null && line.qty > line.stock

const toComplaint = ({ files, ...complaint }: NonNullable<OrderRow['complaint']>) => ({
  ...complaint,
  createdAt: new Date(complaint.createdAt).toISOString(),
  files: toMedia(files),
})

function view(row: OrderRow) {
  const subtotal = Number(row.subtotal)
  const deliveryPrice = Number(row.deliveryPrice)
  return {
    id: row.id,
    status: row.status,
    items: row.items.map(({ id, productId, title, price, qty }) => ({ id, productId, title, price, qty })),
    subtotal,
    deliveryPrice,
    total: (toCents(subtotal) + toCents(deliveryPrice)) / 100,
    deliveryType: row.deliveryType,
    createdAt: row.createdAt.toISOString(),
    confirmDeadline: iso(row.confirmDeadline),
    deliverDeadline: iso(row.deliverDeadline),
    arrivedAt: iso(row.arrivedAt),
    cancelReason: row.cancelReason,
  }
}

export function createOrdersService(deps: {
  pool: pg.Pool
  repository: OrdersRepository
  provider: PaymentProvider | null
  receipts: Receipts
  limiter: RateLimiter
  logger: Logger
}) {
  const { pool, repository, receipts, limiter, logger } = deps

  const provider = () => {
    if (!deps.provider) throw new AppError(503, 'NO_PAYMENTS', 'Оплата ещё не подключена')
    return deps.provider
  }

  // Неоплаченный платёж: остаток возвращается один раз, заказы отменяются.
  async function release(client: pg.PoolClient, checkoutId: string) {
    const locked = await client.query(
      "UPDATE checkouts SET status = 'expired', stock_released_at = now() WHERE id = $1 AND status = 'pending' AND stock_released_at IS NULL",
      [checkoutId],
    )
    if (!locked.rowCount) return false
    for (const order of await orderRows(client, "o.checkout_id = $1 AND o.status = 'awaiting_payment'", [checkoutId])) {
      await returnStock(client, order.id)
      await client.query("UPDATE orders SET status = 'cancelled', cancel_reason = $2 WHERE id = $1", [order.id, NOT_PAID])
      await history(client, order.id, 'cancelled', null)
    }
    return true
  }

  // Отмена оплаченного заказа: возврат денег и остатка. Повторный вызов ничего не делает.
  async function refundOrder(client: pg.PoolClient, order: OrderRow, reason: string, actor: string | null) {
    const changed = await client.query(
      "UPDATE orders SET status = 'refunded', cancel_reason = $2 WHERE id = $1 AND status IN ('paid', 'processing')",
      [order.id, reason],
    )
    if (!changed.rowCount) return false
    await returnStock(client, order.id)
    await client.query(
      `INSERT INTO refunds (payment_id, order_id, amount, reason)
       SELECT p.id, $2, $3, $4 FROM payments p WHERE p.checkout_id = $1 AND p.status = 'succeeded'`,
      [order.checkoutId, order.id, money(toCents(order.subtotal) + toCents(order.deliveryPrice)), reason],
    )
    await history(client, order.id, 'refunded', actor)
    if (actor !== order.ownerId) await notify(client, order.ownerId, 'order.cancelled', order, reason)
    if (actor !== order.buyerId) await notify(client, order.buyerId, 'order.refunded', order, reason)
    return true
  }

  // Возврат у платёжной системы — вне транзакции заказа; строка блокируется, чтобы не вернуть дважды.
  async function processRefunds() {
    const active = deps.provider
    if (!active) return
    for (;;) {
      const done = await withTransaction(pool, async (client) => {
        const { rows } = await client.query<{ id: string; ref: string; amount: string }>(
          `SELECT r.id, p.provider_ref AS ref, r.amount FROM refunds r JOIN payments p ON p.id = r.payment_id
           WHERE r.status = 'required' AND p.provider = $1 ORDER BY r.id LIMIT 1 FOR UPDATE OF r SKIP LOCKED`,
          [active.name],
        )
        const refund = rows[0]
        if (!refund) return true
        const status = await active.refund({ ref: refund.ref, cents: toCents(refund.amount), refundId: refund.id }).then(
          () => 'done',
          (error: unknown) => {
            logger.error({ err: error, refundId: refund.id }, 'возврат не прошёл')
            return 'failed'
          },
        )
        await client.query('UPDATE refunds SET status = $2 WHERE id = $1', [refund.id, status])
        return false
      })
      if (done) return
    }
  }

  // Один платёж на оформление: двойное нажатие не должно создать два счёта.
  async function ensurePayment(checkoutId: string, cents: number) {
    await withTransaction(pool, async (client) => {
      // Второй запрос ждёт здесь, пока первый не запишет платёж.
      await client.query('SELECT 1 FROM checkouts WHERE id = $1 FOR NO KEY UPDATE', [checkoutId])
      const existing = await client.query('SELECT 1 FROM payments WHERE checkout_id = $1', [checkoutId])
      if (existing.rowCount) return
      const active = provider()
      const { ref } = await active.createPayment({ checkoutId, cents })
      await client.query("INSERT INTO payments (checkout_id, provider, provider_ref, amount, status) VALUES ($1, $2, $3, $4, 'pending')", [
        checkoutId,
        active.name,
        ref,
        money(cents),
      ])
    })
  }

  async function payment(userId: string, id: string): Promise<Payment> {
    const checkout = await repository.checkout(userId, id)
    if (!checkout) throw new NotFoundError()
    return {
      checkoutId: checkout.id,
      total: Number(checkout.total),
      status: checkout.status,
      expiresAt: checkout.expiresAt.toISOString(),
      test: provider().test,
    }
  }

  // Единственное место, где заказ становится оплаченным. Повтор того же события ничего не меняет.
  async function handleEvent(providerName: string, event: PaymentEvent): Promise<void> {
    await withTransaction(pool, async (client) => {
      const found = await client.query<{ id: string; checkoutId: string; amount: string }>(
        'SELECT id, checkout_id AS "checkoutId", amount FROM payments WHERE provider = $1 AND provider_ref = $2 FOR UPDATE',
        [providerName, event.ref],
      )
      const paid = found.rows[0]
      if (!paid) throw new NotFoundError()
      const fresh = await client.query(
        'INSERT INTO payment_events (provider, event_id, payment_id, payload) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, event_id) DO NOTHING',
        [providerName, event.eventId, paid.id, { status: event.status, cents: event.cents }],
      )
      if (!fresh.rowCount) return
      const locked = await client.query<{ status: string; userId: string }>(
        'SELECT status, user_id AS "userId" FROM checkouts WHERE id = $1 FOR UPDATE',
        [paid.checkoutId],
      )
      const checkout = locked.rows[0]
      if (!checkout || (checkout.status !== 'pending' && checkout.status !== 'expired')) return
      if (event.status === 'failed') {
        await release(client, paid.checkoutId)
        return
      }
      if (event.cents !== toCents(paid.amount)) throw new AppError(422, 'AMOUNT_MISMATCH', 'Сумма оплаты не совпадает')

      await client.query("UPDATE payments SET status = 'succeeded', updated_at = now() WHERE id = $1", [paid.id])
      const orders = await orderRows(client, 'o.checkout_id = $1 ORDER BY o.id', [paid.checkoutId])

      // Деньги пришли после снятия резерва: берём товар заново, а если его нет — возвращаем оплату.
      if (checkout.status === 'expired' && !(await reserveAgain(client, paid.checkoutId))) {
        await client.query("UPDATE checkouts SET status = 'refund_required' WHERE id = $1", [paid.checkoutId])
        await client.query('INSERT INTO refunds (payment_id, amount, reason) VALUES ($1, $2, $3)', [paid.id, paid.amount, NO_STOCK])
        for (const order of orders) {
          await client.query("UPDATE orders SET status = 'refunded', cancel_reason = $2 WHERE id = $1", [order.id, NO_STOCK])
          await history(client, order.id, 'refunded', null)
          await notify(client, order.buyerId, 'order.refunded', order, NO_STOCK)
        }
        return
      }

      await client.query("UPDATE checkouts SET status = 'paid' WHERE id = $1", [paid.checkoutId])
      for (const order of orders) {
        await client.query(
          "UPDATE orders SET status = 'paid', cancel_reason = NULL, confirm_deadline = now() + make_interval(hours => $2) WHERE id = $1",
          [order.id, CONFIRM_HOURS],
        )
        await history(client, order.id, 'paid', null)
        await notify(client, order.ownerId, 'order.new', order)
      }
      await client.query(
        `DELETE FROM cart_items WHERE user_id = $2 AND product_id IN
           (SELECT i.product_id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.checkout_id = $1)`,
        [paid.checkoutId, checkout.userId],
      )
    })
    await processRefunds()
  }

  async function reserveAgain(client: pg.PoolClient, checkoutId: string): Promise<boolean> {
    const { rows } = await client.query<{ enough: boolean }>(
      `SELECT p.status = 'active' AND (p.stock IS NULL OR p.stock >= i.qty) AS enough
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
       WHERE o.checkout_id = $1 ORDER BY p.id FOR UPDATE OF p`,
      [checkoutId],
    )
    if (!rows.every((row) => row.enough)) return false
    for (const order of await orderRows(client, 'o.checkout_id = $1', [checkoutId])) await takeStock(client, order.id)
    await client.query('UPDATE checkouts SET stock_released_at = NULL WHERE id = $1', [checkoutId])
    return true
  }

  async function ownOrder(userId: string, orderId: string) {
    const order = await repository.ofSeller(userId, orderId)
    if (!order) throw new NotFoundError()
    return order
  }

  async function delivered(client: pg.PoolClient, order: OrderRow, actor: string) {
    const changed = await client.query(
      "UPDATE orders SET status = 'delivered', delivered_at = now() WHERE id = $1 AND status = 'processing'",
      [order.id],
    )
    if (!changed.rowCount) throw wrongState('Этот заказ уже нельзя отметить доставленным')
    await history(client, order.id, 'delivered', actor)
    await recordSale(client, order)
    await notify(client, order.buyerId, 'order.delivered', order)
  }

  // Кто и когда сканировал QR, включая отклонённые попытки: по этому администратор разбирает жалобы.
  const logScan = (db: pg.ClientBase | pg.Pool, userId: string, orderId: string, result: 'delivered' | 'expired' | 'used' | 'blocked') =>
    db.query("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'order.qr_scanned', 'order', $2, $3)", [
      userId,
      orderId,
      { result },
    ])

  const assertDeliverable = (order: OrderRow) => {
    if (order.status === 'delivered') throw new AppError(409, 'ALREADY_USED', `QR заказа №${order.id} уже использован`)
    if (order.status !== 'processing') throw wrongState('Сначала подтвердите заказ')
  }

  return {
    processRefunds,
    handleEvent,
    payment,

    async preview(userId: string): Promise<CheckoutPreview> {
      const lines = await cartLines(pool, userId)
      const ids = [...new Set(lines.map((line) => line.shopId))]
      const options = await deliveryOptions(pool, ids)
      return {
        shops: ids.map((shopId) => {
          const own = lines.filter((line) => line.shopId === shopId)
          return {
            shopId,
            shopName: own[0]?.shopName ?? '',
            pickupAddress: own[0]?.shopAddress ?? '',
            items: own.map((line) => ({
              productId: line.productId,
              title: line.title,
              price: Number(line.price),
              qty: line.qty,
              available: line.stock,
            })),
            subtotal: own.reduce((sum, line) => sum + toCents(line.price) * line.qty, 0) / 100,
            options: options
              .filter((option) => option.shopId === shopId)
              .map((option) => ({ type: option.type, price: Number(option.price), areas: option.areas ?? '' })),
          }
        }),
      }
    },

    async createCheckout(userId: string, input: CheckoutInput): Promise<Payment> {
      provider()
      await limiter.consume(`checkout:${userId}`, 30, 60 * 60)
      const created = await withTransaction(pool, async (client) => {
        // Двойное нажатие: второй запрос того же покупателя ждёт первый и получает его же платёж.
        await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [userId])
        const same = await client.query<{ id: string; total: string }>(
          'SELECT id, total FROM checkouts WHERE user_id = $1 AND idempotency_key = $2',
          [userId, input.key],
        )
        if (same.rows[0]) return { id: same.rows[0].id, cents: toCents(same.rows[0].total) }
        // Без этого можно бесконечно держать весь остаток магазина, ничего не оплачивая.
        const unpaid = await client.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM checkouts
           WHERE user_id = $1 AND status IN ('pending', 'expired') AND created_at > now() - interval '24 hours'`,
          [userId],
        )
        if ((unpaid.rows[0]?.count ?? 0) >= UNPAID_PER_DAY)
          throw new AppError(429, 'TOO_MANY_UNPAID', 'Слишком много неоплаченных заказов за сутки. Попробуйте завтра')
        // Прежний неоплаченный заказ заменяется новым, чтобы товар не резервировался дважды.
        const old = await client.query<{ id: string }>(
          "SELECT id FROM checkouts WHERE user_id = $1 AND status = 'pending' ORDER BY id FOR UPDATE",
          [userId],
        )
        for (const checkout of old.rows) await release(client, checkout.id)

        const lines = await cartLines(client, userId, true)
        if (!lines.length) throw new AppError(422, 'EMPTY_CART', 'Корзина пуста')
        const lacking = lines.find(short)
        if (lacking) throw outOfStock(lacking)
        const shopIds = [...new Set(lines.map((line) => line.shopId))]
        const options = await deliveryOptions(client, shopIds)
        const orders = shopIds.map((shopId) => {
          const own = lines.filter((line) => line.shopId === shopId)
          const type = input.choices.find((choice) => choice.shopId === shopId)?.type
          const option = options.find((o) => o.shopId === shopId && o.type === type)
          if (!option) throw new AppError(422, 'VALIDATION', `Выберите способ получения: «${own[0]?.shopName}»`)
          if (option.type === 'delivery' && !input.contact.address) throw new AppError(422, 'VALIDATION', 'Укажите адрес доставки')
          return {
            shopId,
            own,
            type: option.type,
            delivery: toCents(option.price),
            subtotal: own.reduce((sum, line) => sum + toCents(line.price) * line.qty, 0),
          }
        })
        const total = orders.reduce((sum, order) => sum + order.subtotal + order.delivery, 0)
        if (total !== toCents(input.expectedTotal))
          throw new AppError(409, 'PRICE_CHANGED', 'Цены или доставка изменились. Проверьте сумму и нажмите ещё раз')

        const checkout = await client.query<{ id: string }>(
          `INSERT INTO checkouts (user_id, total, idempotency_key, expires_at)
           VALUES ($1, $2, $3, now() + make_interval(mins => $4)) RETURNING id`,
          [userId, money(total), input.key, RESERVE_MINUTES],
        )
        const checkoutId = checkout.rows[0]?.id as string
        for (const order of orders) {
          const inserted = await client.query<{ id: string }>(
            `INSERT INTO orders (checkout_id, shop_id, buyer_id, subtotal, delivery_price, delivery_type, delivery_address)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [
              checkoutId,
              order.shopId,
              userId,
              money(order.subtotal),
              money(order.delivery),
              order.type,
              { ...input.contact, address: order.type === 'delivery' ? input.contact.address : '' },
            ],
          )
          const orderId = inserted.rows[0]?.id as string
          for (const line of order.own)
            await client.query('INSERT INTO order_items (order_id, product_id, title, price, qty) VALUES ($1, $2, $3, $4, $5)', [
              orderId,
              line.productId,
              line.title,
              line.price,
              line.qty,
            ])
          await takeStock(client, orderId)
          await history(client, orderId, 'awaiting_payment', userId)
        }
        return { id: checkoutId, cents: total }
      })
      await ensurePayment(created.id, created.cents)
      return payment(userId, created.id)
    },

    // Кнопки тестовой оплаты: проходят тот же путь, что и уведомление настоящей платёжной системы.
    async testPay(userId: string, checkoutId: string, status: PaymentEvent['status']): Promise<Payment> {
      const active = provider()
      if (!active.test) throw new NotFoundError()
      const checkout = await repository.checkout(userId, checkoutId)
      if (!checkout) throw new NotFoundError()
      await ensurePayment(checkout.id, toCents(checkout.total))
      const { rows } = await pool.query<{ ref: string }>('SELECT provider_ref AS ref FROM payments WHERE checkout_id = $1', [checkout.id])
      const ref = rows[0]?.ref as string
      await handleEvent(active.name, { eventId: `${ref}-${status}`, ref, status, cents: toCents(checkout.total) })
      return payment(userId, checkoutId)
    },

    async buyerOrders(userId: string, cursor?: string) {
      const list = await repository.listOfBuyer(userId, cursor)
      return { items: list.items.map(buyerView), nextCursor: list.nextCursor }
    },
    async buyerOrder(userId: string, id: string): Promise<BuyerOrder> {
      const order = await repository.ofBuyer(userId, id)
      if (!order || order.status === 'cancelled') throw new NotFoundError()
      return buyerView(order)
    },

    // Покупатель отменяет сам, пока магазин не подтвердил.
    async cancelByBuyer(userId: string, id: string) {
      const order = await repository.ofBuyer(userId, id)
      if (!order) throw new NotFoundError()
      await withTransaction(pool, async (client) => {
        const current = await client.query<{ status: string }>('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [order.id])
        if (current.rows[0]?.status !== 'paid') throw wrongState('Магазин уже подтвердил заказ: напишите в магазин')
        await refundOrder(client, order, 'Отменён покупателем', userId)
      })
      await processRefunds()
    },

    async sellerOrders(userId: string, cursor?: string) {
      const list = await repository.listOfSeller(userId, cursor)
      return { items: list.items.map(sellerView), nextCursor: list.nextCursor }
    },

    async confirm(userId: string, id: string) {
      const order = await ownOrder(userId, id)
      assertShopOpen(order)
      await withTransaction(pool, async (client) => {
        const changed = await client.query(
          `UPDATE orders SET status = 'processing', deliver_deadline = now() + make_interval(days => $2)
           WHERE id = $1 AND status = 'paid' AND confirm_deadline > now()`,
          [order.id, DELIVERY_DAYS],
        )
        if (!changed.rowCount) throw wrongState('Этот заказ уже нельзя подтвердить')
        await history(client, order.id, 'processing', userId)
        await notify(client, order.buyerId, 'order.confirmed', order)
      })
    },

    async cancelBySeller(userId: string, id: string, reason: string) {
      const order = await ownOrder(userId, id)
      await withTransaction(pool, async (client) => {
        if (!(await refundOrder(client, order, reason, userId))) throw wrongState('Этот заказ уже нельзя отменить')
      })
      await processRefunds()
    },

    // «Я на месте»: не чаще раза в 10 минут, чтобы не засыпать покупателя сообщениями.
    async arrived(userId: string, id: string) {
      const order = await ownOrder(userId, id)
      assertShopOpen(order)
      await withTransaction(pool, async (client) => {
        const changed = await client.query(
          `UPDATE orders SET arrived_at = now() WHERE id = $1 AND status = 'processing' AND delivery_type = 'delivery'
             AND (arrived_at IS NULL OR arrived_at < now() - interval '10 minutes')`,
          [order.id],
        )
        if (!changed.rowCount) throw wrongState('Покупатель уже получил это сообщение или заказ не в доставке')
        await notify(client, order.buyerId, 'order.arrived', order)
      })
    },

    async deliverByQr(userId: string, token: string): Promise<{ orderId: string }> {
      await limiter.consume(`scan:${userId}`, 60, 10 * 60)
      const parsed = receipts.parse(token)
      const order = parsed ? await repository.ofSeller(userId, parsed.orderId) : undefined
      const state = order ? receipts.check(token, order.id, order.nonce) : 'bad'
      if (!order || state === 'bad') throw badQr()
      const refused = order.shopBlocked ? 'blocked' : order.status === 'delivered' ? 'used' : state === 'expired' ? 'expired' : null
      if (refused) await logScan(pool, userId, order.id, refused)
      assertShopOpen(order)
      assertDeliverable(order)
      if (state === 'expired') throw expiredQr()
      await withTransaction(pool, async (client) => {
        await delivered(client, order, userId)
        await logScan(client, userId, order.id, 'delivered')
      })
      return { orderId: order.id }
    },

    // Новый QR для своего заказа: прежний перестаёт приниматься, когда кончается его минута.
    async qr(userId: string, id: string): Promise<Qr> {
      const order = await repository.ofBuyer(userId, id)
      if (!order) throw new NotFoundError()
      if (order.status !== 'processing') throw wrongState('QR нужен, только пока заказ ждёт получения')
      return receipts.issue(order.id, order.nonce)
    },

    // QR отсканировать нельзя (сломался телефон): доставку отмечает администратор, причина пишется в журнал.
    async deliverByAdmin(adminId: string, id: string, reason: string): Promise<void> {
      const order = await repository.find(id)
      if (!order) throw new NotFoundError()
      if (order.ownerId === adminId) throw new AppError(403, 'OWN_SHOP', 'Заказ своего магазина отмечает другой администратор')
      await withTransaction(pool, async (client) => {
        await delivered(client, order, adminId)
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'order.delivered_by_admin', 'order', $2, $3)",
          [adminId, order.id, { reason }],
        )
      })
    },
    async adminOrders(cursor?: string, id?: string) {
      const list = await repository.waiting(cursor, id)
      return { items: list.items.map(adminView), nextCursor: list.nextCursor }
    },

    async deliverySettings(userId: string): Promise<DeliveryInput> {
      const found = await repository.delivery(userId)
      if (!found) throw new NotFoundError()
      const courier = found.options.find((option) => option.type === 'delivery')
      return {
        selfDelivery: !!courier,
        price: courier && Number(courier.price) ? String(Number(courier.price)) : '',
        areas: courier?.areas ?? '',
        pickup: found.options.some((option) => option.type === 'pickup'),
      }
    },
    async saveDelivery(userId: string, input: DeliveryInput): Promise<void> {
      const found = await repository.delivery(userId)
      if (!found) throw new NotFoundError()
      await withTransaction(pool, (client) => repository.saveDelivery(client, found.shopId, input))
    },

    // Просроченные резервы и заказы. SKIP LOCKED: несколько копий сервера не мешают друг другу.
    async sweep(): Promise<void> {
      for (;;) {
        const done = await withTransaction(pool, async (client) => {
          const { rows } = await client.query<{ id: string }>(
            "SELECT id FROM checkouts WHERE status = 'pending' AND stock_released_at IS NULL AND expires_at < now() LIMIT 1 FOR UPDATE SKIP LOCKED",
          )
          if (!rows[0]) return true
          await release(client, rows[0].id)
          return false
        })
        if (done) break
      }
      for (;;) {
        const done = await withTransaction(pool, async (client) => {
          const { rows } = await client.query<{ id: string; status: string }>(
            `SELECT id, status FROM orders
             WHERE (status = 'paid' AND confirm_deadline < now()) OR (status = 'processing' AND deliver_deadline < now())
             LIMIT 1 FOR UPDATE SKIP LOCKED`,
          )
          if (!rows[0]) return true
          const order = (await orderRows(client, 'o.id = $1', [rows[0].id]))[0] as OrderRow
          await refundOrder(client, order, rows[0].status === 'paid' ? AUTO_UNCONFIRMED : AUTO_UNDELIVERED, null)
          return false
        })
        if (done) break
      }
      await processRefunds()
    },
  }

  function buyerView(row: OrderRow): BuyerOrder {
    const complaint = row.complaint && toComplaint(row.complaint)
    // Отзыв нельзя оставить на заказ, который покупатель не получил.
    const received = row.status === 'delivered' && !(complaint?.kind === 'not_received' && complaint.status !== 'rejected')
    return {
      ...view(row),
      shopName: row.shopName,
      shopSlug: row.shopSlug,
      shopAddress: row.shopAddress,
      shopPhone: row.shopPhone,
      checkoutId: row.checkoutId,
      refunded: row.refunded,
      qrAvailable: row.status === 'processing',
      disputed: row.disputed,
      canComplain: row.status === 'delivered' && !complaint && !!row.holdUntil && row.holdUntil.getTime() > Date.now(),
      complainUntil: row.status === 'delivered' ? iso(row.holdUntil) : null,
      complaint,
      canReview: received,
      items: row.items.map((item) => ({
        ...item,
        review: item.review && { ...item.review, files: toMedia(item.review.files) },
      })),
    }
  }

  function sellerView(row: OrderRow): SellerOrder {
    return { ...view(row), contact: row.contact, disputed: row.disputed, complaint: row.complaint && toComplaint(row.complaint) }
  }

  function adminView(row: OrderRow): AdminOrder {
    return { ...view(row), shopName: row.shopName, shopPhone: row.shopPhone, contact: row.contact }
  }
}
export type OrdersService = ReturnType<typeof createOrdersService>
