import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_MAX_BYTES, PHOTOS_MAX } from '@bozor/shared'
import { Router } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { AppError, NotFoundError } from '../../errors/app-error'

const FILE_NAME = /^[0-9a-f-]{36}\.webp$/

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LOGO_MAX_BYTES, files: PHOTOS_MAX, fields: 1, fieldSize: 20_000 },
})
export const logoUpload = upload.single('logo')
export const avatarUpload = upload.single('avatar')
export const photosUpload = upload.array('photos', PHOTOS_MAX)

export const imageUrl = (file: string) => `/api/v1/uploads/${file}`

export const logoUrl = (file: string | null) => (file ? imageUrl(file) : null)

// Диск сервера. Для нескольких копий API нужен S3 — подключается на этапе развёртывания.
export function createImageStorage(directory: string) {
  return {
    // Тип проверяется по содержимому файла. Перекодирование убирает EXIF и всё постороннее.
    async save(input: Buffer, size = 512): Promise<string> {
      let output: Buffer
      try {
        const image = sharp(input, { limitInputPixels: 40_000_000 })
        const { format } = await image.metadata()
        if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new Error('format')
        output = await image.rotate().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer()
      } catch {
        throw new AppError(422, 'BAD_IMAGE', 'Это не фото. Выберите другой снимок.')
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
export type ImageStorage = ReturnType<typeof createImageStorage>

export function uploadRoutes(directory: string): Router {
  const router = Router()
  // Копия в JPEG для предпросмотра ссылок в мессенджерах.
  router.get('/og/:name.jpg', async (req, res) => {
    const file = `${req.params.name}.webp`
    if (!FILE_NAME.test(file)) throw new NotFoundError()
    // Через память: по пути sharp держит файл открытым, и его не удалить.
    const jpeg = await readFile(join(directory, file))
      .then((bytes) => sharp(bytes).jpeg({ quality: 82 }).toBuffer())
      .catch(() => {
        throw new NotFoundError()
      })
    res.set('Cache-Control', 'public, max-age=86400').type('jpeg').send(jpeg)
  })
  router.get('/:file', (req, res, next) => {
    const { file } = req.params
    if (!FILE_NAME.test(file)) throw new NotFoundError()
    res.sendFile(file, { root: directory, maxAge: '1d' }, (error) => {
      if (error && !res.headersSent) next(new NotFoundError())
    })
  })
  return router
}
