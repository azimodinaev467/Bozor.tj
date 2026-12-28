'use client'

import jsQR from 'jsqr'
import { useEffect, useRef, useState } from 'react'
import { secondary } from '@/lib/styles'

// Камера работает, только пока этот блок на экране. Браузер даёт её лишь по HTTPS (и на localhost).
export function Scanner({ onFound, onClose }: { onFound: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const found = useRef(onFound)
  const [failed, setFailed] = useState(false)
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
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop())
      video.current.srcObject = stream
      await video.current.play()
      timer = setInterval(read, 250)
    }
    void start().catch(() => !stopped && setFailed(true))
    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return (
    <div className="grid gap-3">
      {failed ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          Камера недоступна. Разрешите доступ к камере в настройках браузера или введите код из заказа.
        </p>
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
