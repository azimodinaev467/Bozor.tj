import type { ProductInput } from '@bozor/shared'
import { AppError, ForbiddenError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { ImageStorage } from '../uploads/images'
import type { Photo, ProductData, ProductsRepository } from './products.repository'

const toData = (input: ProductInput): ProductData => ({
  title: input.title,
  description: input.description,
  categoryId: input.categoryId,
  price: input.price.replace(',', '.'),
  discount: Number(input.discount || 0),
  stock: input.stock === '' ? null : Number(input.stock),
})

export function createProductsService(deps: {
  repository: ProductsRepository
  images: ImageStorage
  limiter: RateLimiter
  categoryExists: (id: string) => Promise<boolean>
}) {
  const { repository, images, limiter } = deps

  async function check(userId: string, input: ProductInput) {
    await limiter.consume(`product:${userId}`, 60, 60 * 60)
    if (!(await deps.categoryExists(input.categoryId))) throw new AppError(422, 'VALIDATION', 'Выберите категорию')
  }

  const removeAll = (files: string[]) => Promise.all(files.map((file) => images.remove(file)))

  // Если хоть один файл не картинка или запись не удалась, сохранённые файлы удаляются.
  async function withPhotos<T>(files: Buffer[], write: (photos: Photo[]) => Promise<T>): Promise<T> {
    const saved: string[] = []
    try {
      const photos: Photo[] = []
      for (const input of files) {
        const file = await images.save(input, 1200)
        saved.push(file)
        const thumb = await images.save(input, 480)
        saved.push(thumb)
        photos.push({ file, thumb })
      }
      const result = await write(photos)
      if (result === null) await removeAll(saved)
      return result
    } catch (error) {
      await removeAll(saved)
      throw error
    }
  }

  return {
    async create(userId: string, input: ProductInput, files: Buffer[]): Promise<string> {
      await check(userId, input)
      const shop = await repository.shopForPublishing(userId)
      if (!shop) throw new ForbiddenError()
      if (!shop.subscribed)
        throw new AppError(403, 'NO_SUBSCRIPTION', 'Нет активной подписки: добавить товар нельзя. Подписку включает администратор.')
      if (!files.length) throw new AppError(422, 'VALIDATION', 'Добавьте хотя бы одно фото')
      return withPhotos(files, (photos) => repository.create(shop.id, toData(input), photos))
    },

    async update(userId: string, id: string, input: ProductInput, files: Buffer[]): Promise<void> {
      await check(userId, input)
      // Сначала проверка владельца, чтобы не обрабатывать чужие файлы впустую.
      if (!(await repository.findOwn(userId, id))) throw new NotFoundError()
      const replaced = await withPhotos(files, (photos) => repository.update(userId, id, toData(input), photos))
      if (replaced === null) throw new NotFoundError()
      await removeAll(replaced)
    },

    async remove(userId: string, id: string): Promise<void> {
      if (!(await repository.remove(userId, id))) throw new NotFoundError()
    },
  }
}
export type ProductsService = ReturnType<typeof createProductsService>
