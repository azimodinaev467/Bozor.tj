import { AppError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import type { AuthRepository, UserRecord } from '../auth/auth.repository'
import type { ImageStorage } from '../uploads/images'

export function createProfileService(deps: { repository: AuthRepository; images: ImageStorage; limiter: RateLimiter }) {
  const { repository, images, limiter } = deps
  return {
    // Новое фото сохраняется, прежний файл удаляется.
    async setAvatar(user: UserRecord, input: Buffer | undefined): Promise<UserRecord> {
      await limiter.consume(`avatar:${user.id}`, 20, 60 * 60)
      if (!input) throw new AppError(422, 'VALIDATION', 'Выберите фото')
      const file = await images.save(input, 256)
      let previous: string | null
      try {
        previous = await repository.setAvatar(user.id, file)
      } catch (error) {
        await images.remove(file)
        throw error
      }
      if (previous) await images.remove(previous)
      return { ...user, avatar: file }
    },
  }
}
export type ProfileService = ReturnType<typeof createProfileService>
