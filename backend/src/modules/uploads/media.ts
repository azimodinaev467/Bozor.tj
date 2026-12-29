import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_MAX_BYTES, PHOTOS_MAX, VIDEO_MAX_BYTES, type Media } from '@bozor/shared'
import type { Request, RequestHandler } from 'express'
import multer, { MulterError } from 'multer'
import { AppError } from '../../errors/app-error'
import { createImageStorage } from './images'
import { isPlayableVideo } from './video'

export interface SavedMedia {
  file: string
  kind: Media['kind']
}

export interface StoredMedia extends SavedMedia {
  size: number
}

export const mediaUrl = (file: string) => `/api/v1/media/${file}`
export const toMedia = (files: SavedMedia[] | null): Media[] => (files ?? []).map(({ file, kind }) => ({ url: mediaUrl(file), kind }))

// Вложения жалобы, отзыва или сообщения как JSON-массив.
export const attachmentsSql = (owner: 'report_id' | 'review_id' | 'message_id', id: string) =>
  `(SELECT json_agg(json_build_object('file', a.file, 'kind', a.kind) ORDER BY a.id) FROM attachments a WHERE a.${owner} = ${id})`

// Настоящий тип видео по первым байтам: расширение и Content-Type присылает клиент, им не верим.
export function videoType(head: Buffer): 'mp4' | 'mov' | 'webm' | null {
  if (head.length >= 12 && head.toString('latin1', 4, 8) === 'ftyp') {
    const brand = head.toString('latin1', 8, 12)
    if (brand === 'qt  ') return 'mov'
    // HEIC и AVIF устроены так же, но это картинки.
    return /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|3gp\d|3g2a|dash|mmp4)$/.test(brand) ? 'mp4' : null
  }
  return head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3 && head.includes('webm') ? 'webm' : null
}

const badVideo = () => new AppError(422, 'BAD_VIDEO', 'Это видео не открывается. Снимите новое.')

async function firstBytes(path: string): Promise<Buffer> {
  const file = await open(path, 'r')
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(64), 0, 64, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

// Фото и видео отзывов, жалоб и чатов лежат отдельно от картинок товаров: общий адрес /uploads их не отдаёт.
export function createMediaStorage(uploadDir: string) {
  const directory = join(uploadDir, 'media')
  const temporary = join(uploadDir, 'tmp')
  const images = createImageStorage(directory)
  // Большие файлы пишутся сразу на диск, а не в память.
  const parse = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, done) => {
        mkdir(temporary, { recursive: true }).then(
          () => done(null, temporary),
          (error: Error) => done(error, temporary),
        )
      },
    }),
    limits: { fileSize: VIDEO_MAX_BYTES, files: PHOTOS_MAX + 1, fields: 1, fieldSize: 20_000 },
  }).fields([
    { name: 'photos', maxCount: PHOTOS_MAX },
    { name: 'video', maxCount: 1 },
  ])

  const uploaded = (req: Request) => {
    const files = req.files as { photos?: Express.Multer.File[]; video?: Express.Multer.File[] } | undefined
    return { photos: files?.photos ?? [], video: files?.video ?? [] }
  }

  const receive: RequestHandler = (req, res, next) => {
    // Временные файлы удаляются после ответа, каким бы он ни был.
    res.on('close', () => {
      const { photos, video } = uploaded(req)
      // У оборванной загрузки файл ещё может быть без пути: такие убирает сам multer.
      for (const file of [...photos, ...video]) if (file.path) void rm(file.path, { force: true })
    })
    parse(req, res, (error: unknown) => {
      if (error instanceof MulterError)
        return next(
          error.code === 'LIMIT_FILE_SIZE'
            ? new AppError(
                413,
                'TOO_LARGE',
                error.field === 'photos' ? 'Фото слишком большое. Выберите другое.' : 'Видео слишком большое. Снимите покороче.',
              )
            : new AppError(400, 'TOO_MANY_FILES', `Не больше ${PHOTOS_MAX} фото и одного видео`),
        )
      next(error)
    })
  }

  const remove = async (saved: SavedMedia[]) => {
    await Promise.all(saved.map(({ file }) => rm(join(directory, file), { force: true })))
  }

  return {
    directory,
    receive,
    remove,
    count: (req: Request) => uploaded(req).photos.length + uploaded(req).video.length,
    bytes: (req: Request) => [...uploaded(req).photos, ...uploaded(req).video].reduce((sum, file) => sum + file.size, 0),
    async save(req: Request): Promise<StoredMedia[]> {
      const { photos, video } = uploaded(req)
      const saved: StoredMedia[] = []
      const sizeOf = async (file: string) => (await stat(join(directory, file))).size
      try {
        for (const photo of photos) {
          if (photo.size > LOGO_MAX_BYTES) throw new AppError(413, 'TOO_LARGE', 'Фото слишком большое. Выберите другое.')
          // Картинка проверяется по содержимому и перекодируется без EXIF.
          const file = await images.save(await readFile(photo.path), 1600)
          saved.push({ file, kind: 'photo', size: await sizeOf(file) })
        }
        for (const clip of video) {
          const type = videoType(await firstBytes(clip.path))
          if (!type || !(await isPlayableVideo(clip.path, type))) throw badVideo()
          const file = `${randomUUID()}.${type}`
          await mkdir(directory, { recursive: true })
          await rename(clip.path, join(directory, file))
          saved.push({ file, kind: 'video', size: clip.size })
        }
      } catch (error) {
        await remove(saved)
        throw error
      }
      return saved
    },
  }
}
export type MediaStorage = ReturnType<typeof createMediaStorage>
