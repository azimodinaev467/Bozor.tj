import type { ApplicationInput, Delivery, Role } from '@bozor/shared'
import { AppError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { ImageStorage } from '../uploads/images'
import type { SellersRepository } from './sellers.repository'

const adminCannotSell = () => new AppError(403, 'ADMIN_CANNOT_SELL', 'Администратор не может открыть магазин')
const alreadySeller = () => new AppError(409, 'ALREADY_SELLER', 'У вас уже есть магазин')
const pendingExists = () => new AppError(409, 'PENDING_EXISTS', 'Ваша заявка уже на проверке')

const toDelivery = (input: ApplicationInput): Delivery => ({
  self: input.selfDelivery ? { price: Number(input.deliveryPrice.replace(',', '.')), areas: input.deliveryAreas } : null,
  pickup: input.pickup,
})

export function createSellersService(deps: { repository: SellersRepository; logos: ImageStorage; limiter: RateLimiter }) {
  const { repository, logos, limiter } = deps
  return {
    async submit(user: { id: string; roles: Role[] }, input: ApplicationInput, logoFile?: Buffer): Promise<void> {
      if (user.roles.includes('admin')) throw adminCannotSell()
      await limiter.consume(`application:${user.id}`, 5, 60 * 60)
      if (user.roles.includes('seller') || (await repository.hasShop(user.id))) throw alreadySeller()
      if (!(await repository.categoryExists(input.categoryId))) throw new AppError(422, 'VALIDATION', 'Выберите категорию')

      const logo = logoFile ? await logos.save(logoFile) : null
      let created: string | undefined
      try {
        created = await repository.create({ ...input, userId: user.id, logo, delivery: toDelivery(input) })
      } finally {
        if (!created && logo) await logos.remove(logo)
      }
      if (!created) throw pendingExists()
    },

    async review(id: string, adminId: string, rejectReason: string | null): Promise<void> {
      const result = await repository.review(id, adminId, rejectReason)
      if (result === 'missing') throw new NotFoundError()
      if (result === 'reviewed') throw new AppError(409, 'ALREADY_REVIEWED', 'Заявка уже рассмотрена')
      if (result === 'admin') throw adminCannotSell()
    },
  }
}
export type SellersService = ReturnType<typeof createSellersService>
