'use client'

import { VIDEO_MAX_BYTES } from '@bozor/shared'
import { useCallback, useRef, useState, type ChangeEvent } from 'react'
import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { Modal } from '@/components/modal'

type Kind = 'photo' | 'video'

// Крупные кнопки: ими пользуются и пожилые люди.
const big =
  'inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-4 text-lg font-bold hover:bg-soft disabled:cursor-default disabled:opacity-50'

const kinds = {
  photo: {
    accept: 'image/jpeg,image/png,image/webp',
    // С полным списком типов часть телефонов не открывает камеру.
    camera: 'image/*',
    prefix: 'image/',
    icon: 'camera',
    add: 'Добавить фото',
    shoot: 'Сделать снимок',
    wrong: 'Это не фото. Выберите другой снимок.',
  },
  video: {
    accept: 'video/mp4,video/quicktime,video/webm',
    camera: 'video/*',
    prefix: 'video/',
    icon: 'video',
    add: 'Добавить видео',
    shoot: 'Снять видео',
    wrong: 'Это не видео. Выберите другой файл.',
  },
} as const

// На телефоне — меню «снимок или галерея», на компьютере сразу окно выбора файла.
export function PickButton({
  kind,
  label = kinds[kind].add,
  multiple = false,
  selfie = false,
  disabled = false,
  busy = false,
  onPick,
}: {
  kind: Kind
  label?: string
  multiple?: boolean
  selfie?: boolean
  disabled?: boolean
  busy?: boolean
  onPick: (files: File[]) => void
}) {
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)
  const { accept, camera: cameraAccept, icon, shoot } = kinds[kind]
  const name = kind === 'photo' ? 'Фото' : 'Видео'

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])]
    // Чтобы тот же файл можно было выбрать ещё раз после «Удалить» или ошибки.
    event.target.value = ''
    if (files.length) onPick(files)
  }
  const choose = (input: HTMLInputElement | null) => {
    input?.click()
    setMenu(false)
  }

  return (
    <>
      <BusyButton
        type="button"
        className={big}
        busy={busy}
        disabled={disabled}
        onClick={() => (window.matchMedia('(pointer: coarse)').matches ? setMenu(true) : gallery.current?.click())}
      >
        <Icon name={icon} size={28} />
        {label}
      </BusyButton>
      <input ref={gallery} type="file" hidden multiple={multiple} accept={accept} aria-label={`${name} из галереи`} onChange={change} />
      <input
        ref={camera}
        type="file"
        hidden
        accept={cameraAccept}
        capture={selfie ? 'user' : 'environment'}
        aria-label={`${name} с камеры`}
        onChange={change}
      />
      {menu && (
        <Modal sheet title={label} close={() => setMenu(false)}>
          <div className="grid gap-3">
            <button type="button" className={`${big} py-4`} onClick={() => choose(camera.current)}>
              <Icon name={icon} size={28} />
              {shoot}
            </button>
            <button type="button" className={`${big} py-4`} onClick={() => choose(gallery.current)}>
              <Icon name="image" size={28} />
              Выбрать из галереи
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

function Preview({ file, kind, label, remove }: { file: File; kind: Kind; label: string; remove: () => void }) {
  // Адрес картинки живёт, пока она на экране.
  const source = useCallback(
    (node: HTMLImageElement | HTMLVideoElement | null) => {
      if (!node) return
      const url = URL.createObjectURL(file)
      node.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
  return (
    <li className={`grid content-start gap-2 ${kind === 'video' ? 'col-span-full max-w-sm' : ''}`}>
      {kind === 'video' ? (
        <video ref={source} controls playsInline preload="metadata" aria-label={label} className="max-h-72 w-full rounded-2xl bg-soft" />
      ) : (
        <img ref={source} alt={label} className="aspect-square w-full rounded-2xl border border-line object-cover" />
      )}
      <button type="button" className={big} aria-label={`Удалить: ${label}`} onClick={remove}>
        <Icon name="trash" size={24} />
        Удалить
      </button>
    </li>
  )
}

export function FilePicker({
  photos,
  video = null,
  withVideo = false,
  max,
  hint,
  locked = false,
  onChange,
}: {
  photos: File[]
  video?: File | null
  withVideo?: boolean
  max: number
  hint: string
  // Пока файлы отправляются, менять выбор поздно.
  locked?: boolean
  onChange: (next: { photos: File[]; video: File | null }) => void
}) {
  const [problem, setProblem] = useState('')

  const addPhotos = (picked: File[]) => {
    // Пустой тип бывает у некоторых телефонов: такой файл проверит сервер.
    const right = picked.filter((file) => !file.type || file.type.startsWith(kinds.photo.prefix))
    const room = max - photos.length
    setProblem(
      right.length < picked.length ? kinds.photo.wrong : right.length > room ? `Можно не больше ${max} фото. Лишние не добавили.` : '',
    )
    onChange({ photos: [...photos, ...right.slice(0, room)], video })
  }
  const addVideo = ([file]: File[]) => {
    if (!file) return
    if (file.type && !file.type.startsWith(kinds.video.prefix)) return setProblem(kinds.video.wrong)
    if (file.size > VIDEO_MAX_BYTES) return setProblem('Видео слишком большое. Снимите покороче.')
    setProblem('')
    onChange({ photos, video: file })
  }
  const remove = (next: { photos: File[]; video: File | null }) => {
    setProblem('')
    onChange(next)
  }

  return (
    <fieldset disabled={locked} className="grid min-w-0 gap-3">
      <div className={`grid gap-2 ${withVideo ? 'sm:grid-cols-2' : ''}`}>
        <PickButton kind="photo" multiple={max - photos.length > 1} disabled={photos.length >= max} onPick={addPhotos} />
        {withVideo && <PickButton kind="video" disabled={video !== null} onPick={addVideo} />}
      </div>
      <p className="text-base text-muted">{hint}</p>
      {(photos.length > 0 || video) && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
          {photos.map((file, index) => (
            <Preview
              key={`${file.name}:${file.size}:${file.lastModified}:${index}`}
              file={file}
              kind="photo"
              label={max > 1 ? `фото ${index + 1}` : 'фото'}
              remove={() => remove({ photos: photos.filter((other) => other !== file), video })}
            />
          ))}
          {video && <Preview file={video} kind="video" label="видео" remove={() => remove({ photos, video: null })} />}
        </ul>
      )}
      {max > 1 && photos.length > 0 && (
        <p aria-live="polite" className="text-lg font-bold">
          Добавлено {photos.length} из {max}
        </p>
      )}
      {problem && (
        <p role="alert" className="text-base font-semibold text-danger">
          {problem}
        </p>
      )}
    </fieldset>
  )
}
