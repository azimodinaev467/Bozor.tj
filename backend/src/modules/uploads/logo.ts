import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_MAX_BYTES } from '@bozor/shared'
import { Router } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { AppError, NotFoundError } from '../../errors/app-error'

const FILE_NAME = /^[0-9a-f-]{36}\.webp$/

export const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LOGO_MAX_BYTES, files: 1, fields: 1, fieldSize: 20_000 },
}).single('logo')

export const logoUrl = (file: string | null) => (file ? `/api/v1/uploads/${file}` : null)

// Диск сервера. Для нескольких копий API нужен S3 — подключается на этапе развёртывания.
export function createLogoStorage(directory: string) {
  return {
    // Тип проверяется по содержимому файла. Перекодирование убирает EXIF и всё постороннее.
    async save(input: Buffer): Promise<string> {
      let output: Buffer
      try {
        const image = sharp(input, { limitInputPixels: 40_000_000 })
        const { format } = await image.metadata()
        if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new Error('format')
        output = await image.rotate().resize(512, 512, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer()
      } catch {
        throw new AppError(422, 'BAD_IMAGE', 'Логотип должен быть картинкой JPG, PNG или WebP')
      }
      const file = `${randomUUID()}.webp`
      await mkdir(directory, { recursive: true })
      await writeFile(join(directory, file), output)
      return file
    },
    async remove(file: string): Promise<void> {
      await rm(join(directory, file), { force: true })
    },
  }
}
export type LogoStorage = ReturnType<typeof createLogoStorage>

export function uploadRoutes(directory: string): Router {
  const router = Router()
  router.get('/:file', (req, res, next) => {
    const { file } = req.params
    if (!FILE_NAME.test(file)) throw new NotFoundError()
    res.sendFile(file, { root: directory, maxAge: '1d' }, (error) => {
      if (error && !res.headersSent) next(new NotFoundError())
    })
  })
  return router
}
