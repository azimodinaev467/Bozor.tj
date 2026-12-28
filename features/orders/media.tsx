'use client'

import { LOGO_MAX_BYTES, PHOTOS_MAX, VIDEO_MAX_BYTES, type Media } from '@bozor/shared'
import { useState } from 'react'
import { shrinkPhoto } from '@/lib/image'

export interface Files {
  photos: File[]
  video: File | null
}
export const noFiles: Files = { photos: [], video: null }
export const hasFiles = (files: Files) => files.photos.length > 0 || files.video !== null

// Что не так с выбранными файлами. Сервер проверяет то же самое сам.
export function filesProblem(files: Files): string {
  if (files.photos.length > PHOTOS_MAX) return `Не больше ${PHOTOS_MAX} фото`
  if (files.video && files.video.size > VIDEO_MAX_BYTES) return 'Видео не больше 50 МБ'
  return ''
}

// Фото уменьшаются до отправки, как в объявлениях; видео уходит как есть.
export async function filesForm(data: object, files: Files): Promise<FormData> {
  const body = new FormData()
  body.set('data', JSON.stringify(data))
  for (const photo of files.photos) {
    const ready = await shrinkPhoto(photo)
    if (ready.size > LOGO_MAX_BYTES) throw new Error('Не удалось уменьшить фото. Выберите другое.')
    body.append('photos', ready)
  }
  if (files.video) body.set('video', files.video)
  return body
}

export function MediaPicker({ files, onChange }: { files: Files; onChange: (files: Files) => void }) {
  const [problem, setProblem] = useState('')
  const change = (next: Files) => {
    setProblem(filesProblem(next))
    onChange(next)
  }
  return (
    <div className="grid gap-3">
      <label className="grid gap-1 text-sm font-semibold">
        Фото (до {PHOTOS_MAX})
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="w-full min-w-0"
          onChange={(event) => change({ ...files, photos: [...(event.target.files ?? [])] })}
        />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Видео (одно, до 50 МБ)
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          className="w-full min-w-0"
          onChange={(event) => change({ ...files, video: event.target.files?.[0] ?? null })}
        />
      </label>
      {problem && <p className="text-sm text-danger">{problem}</p>}
    </div>
  )
}

export function MediaList({ files }: { files: Media[] }) {
  if (!files.length) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((file, index) => (
        <li key={file.url} className={file.kind === 'video' ? 'w-full max-w-sm' : ''}>
          {file.kind === 'video' ? (
            <video src={file.url} controls preload="metadata" playsInline className="max-h-72 w-full rounded-2xl bg-soft" />
          ) : (
            <a href={file.url} target="_blank" rel="noreferrer">
              <img
                src={file.url}
                alt={`Фото ${index + 1}`}
                loading="lazy"
                className="size-20 rounded-2xl border border-line object-cover"
              />
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}
