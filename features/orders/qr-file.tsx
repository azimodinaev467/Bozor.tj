'use client'

import jsQR from 'jsqr'
import { useState } from 'react'

// Только для разработки: читает QR из картинки вместо камеры.
export function QrFile({ onFound }: { onFound: (text: string) => void }) {
  const [failed, setFailed] = useState(false)
  const read = async (file: File) => {
    setFailed(false)
    const picture = await createImageBitmap(file)
    const scale = Math.min(1, 1024 / picture.width)
    const canvas = document.createElement('canvas')
    canvas.width = picture.width * scale
    canvas.height = picture.height * scale
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const frame = context.getImageData(0, 0, canvas.width, canvas.height)
    const code = jsQR(frame.data, frame.width, frame.height)
    if (code?.data) onFound(code.data)
    else setFailed(true)
  }
  return (
    <label className="grid gap-1 rounded-2xl border border-dashed border-ink p-3 text-sm font-semibold">
      Режим разработки: картинка QR вместо камеры
      <input
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Тот же файл можно выбрать ещё раз.
          event.target.value = ''
          if (file) void read(file).catch(() => setFailed(true))
        }}
      />
      {failed && <span className="text-danger">QR на картинке не найден.</span>}
    </label>
  )
}
