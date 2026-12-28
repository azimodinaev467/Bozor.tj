'use client'

import jsQR from 'jsqr'
import { useEffect, useRef, useState } from 'react'
import { primary, secondary } from '@/lib/styles'

type Failure = 'denied' | 'missing' | 'insecure' | 'busy'

const HELP: Record<Failure, { title: string; steps: string[] }> = {
  denied: {
    title: 'Нет доступа к камере. Как разрешить:',
    steps: [
      'Android (Chrome): значок слева от адреса сайта → «Разрешения» → «Камера» → «Разрешить».',
      'iPhone: «Настройки» → «Safari» → «Камера» → «Разрешить». Если сайт добавлен на экран «Домой», закройте его и откройте снова.',
      'Компьютер: значок камеры или замка в адресной строке → «Камера» → «Разрешить».',
    ],
  },
  missing: { title: 'Камера на этом устройстве не найдена.', steps: ['Откройте кабинет магазина на телефоне с камерой.'] },
  insecure: { title: 'Камера работает только по защищённому адресу.', steps: ['Откройте сайт по адресу, который начинается с https://'] },
  busy: {
    title: 'Камера не открылась.',
    steps: ['Закройте другие приложения и вкладки, которые используют камеру, и попробуйте снова.'],
  },
}

const failureOf = (error: unknown): Failure => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  return 'busy'
}

// Камера работает, только пока этот блок на экране. Браузер даёт её лишь по HTTPS (и на localhost).
export function Scanner({ onFound, onClose }: { onFound: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const found = useRef(onFound)
  const [failure, setFailure] = useState<Failure | null>(null)
  // Новая попытка после того, как доступ разрешили.
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    found.current = onFound
  }, [onFound])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    const canvas = document.createElement('canvas')
    const read = () => {
      const view = video.current
      if (!view?.videoWidth) return
      // Уменьшенного кадра хватает для распознавания, а телефон не перегружается.
      const scale = Math.min(1, 640 / view.videoWidth)
      canvas.width = view.videoWidth * scale
      canvas.height = view.videoHeight * scale
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return
      context.drawImage(view, 0, 0, canvas.width, canvas.height)
      const frame = context.getImageData(0, 0, canvas.width, canvas.height)
      const code = jsQR(frame.data, frame.width, frame.height)
      if (!code?.data) return
      clearInterval(timer)
      found.current(code.data)
    }
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setFailure('insecure')
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop())
      video.current.srcObject = stream
      await video.current.play()
      timer = setInterval(read, 250)
    }
    void start().catch((error: unknown) => !stopped && setFailure(failureOf(error)))
    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [attempt])

  return (
    <div className="grid gap-3">
      {failure ? (
        <>
          <div role="alert" className="grid gap-2 text-sm">
            <p className="font-bold text-danger">{HELP[failure].title}</p>
            {HELP[failure].steps.map((step) => (
              <p key={step}>{step}</p>
            ))}
            <p>Если камера так и не заработает, доставку может отметить администратор площадки.</p>
          </div>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setFailure(null)
              setAttempt(attempt + 1)
            }}
          >
            Попробовать снова
          </button>
        </>
      ) : (
        <>
          <p className="text-sm">Наведите камеру на QR покупателя.</p>
          <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-2xl bg-ink object-cover" />
        </>
      )}
      <button type="button" className={`${secondary} justify-self-start`} onClick={onClose}>
        Закрыть камеру
      </button>
    </div>
  )
}
