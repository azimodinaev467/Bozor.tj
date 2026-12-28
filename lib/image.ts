// Фото с телефона весит 5–15 МБ, а на сайте показывается не больше 1200px.
// Уменьшаем до отправки: быстрее на медленной сети и не упирается в лимит сервера.
export const PHOTO_SIDE = 1600
const SMALL_FILE = 1024 * 1024

export function fitWithin(width: number, height: number, side = PHOTO_SIDE) {
  const scale = Math.min(1, side / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= SMALL_FILE) return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const size = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) return file
    // JPEG не умеет прозрачность: без подложки прозрачный фон станет чёрным.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: blob.type }) : file
  } catch {
    // Браузер не смог прочитать файл: сервер сам ответит, что это не картинка.
    return file
  }
}
