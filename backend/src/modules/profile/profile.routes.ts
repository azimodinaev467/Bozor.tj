import { Router } from 'express'
import { UnauthorizedError } from '../../errors/app-error'
import { toUser } from '../auth/auth.service'
import { avatarUpload } from '../uploads/images'
import type { ProfileService } from './profile.service'

// Только для вошедших и только своё фото: id берётся из сессии.
export function avatarRoutes(service: ProfileService): Router {
  const router = Router()
  router.put('/', avatarUpload, async (req, res) => {
    if (!req.user) throw new UnauthorizedError()
    res.json({ data: toUser(await service.setAvatar(req.user, req.file?.buffer)) })
  })
  return router
}
