import { open, type FileHandle } from 'node:fs/promises'

// Проверяется строение всего файла, а не только начало: за настоящим заголовком не спрячешь страницу или программу.
// Кадры не раскодируются — для этого нужен ffmpeg.

const MOOV_MAX = 20 * 1024 * 1024
const TYPE = /^[\x20-\x7e\xa9]{4}$/

interface Box {
  type: string
  start: number
  end: number
}

// Блоки MP4/MOV внутри буфера. null — что-то не сходится по размерам.
function boxes(data: Buffer): Box[] | null {
  const list: Box[] = []
  let at = 0
  while (at + 8 <= data.length) {
    let size = data.readUInt32BE(at)
    let header = 8
    if (size === 1) {
      if (at + 16 > data.length) return null
      size = Number(data.readBigUInt64BE(at + 8))
      header = 16
    } else if (size === 0) size = data.length - at
    if (size < header || at + size > data.length) return null
    list.push({ type: data.toString('latin1', at + 4, at + 8), start: at + header, end: at + size })
    at += size
  }
  return list
}

const inside = (data: Buffer, type: string): Buffer[] =>
  (boxes(data) ?? []).filter((box) => box.type === type).map((box) => data.subarray(box.start, box.end))

// В описании фильма должна быть хотя бы одна дорожка с изображением.
const hasPicture = (moov: Buffer) =>
  inside(moov, 'trak')
    .flatMap((trak) => inside(trak, 'mdia'))
    .flatMap((mdia) => inside(mdia, 'hdlr'))
    .some((hdlr) => hdlr.length >= 12 && hdlr.toString('latin1', 8, 12) === 'vide')

async function read(file: FileHandle, position: number, length: number): Promise<Buffer> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, position)
  return buffer.subarray(0, bytesRead)
}

async function playableMp4(file: FileHandle, size: number): Promise<boolean> {
  let at = 0
  let picture = false
  let frames = false
  while (at + 8 <= size) {
    const head = await read(file, at, 16)
    let length = head.readUInt32BE(0)
    let header = 8
    if (length === 1 && head.length === 16) {
      length = Number(head.readBigUInt64BE(8))
      header = 16
    } else if (length === 0) length = size - at
    const type = head.toString('latin1', 4, 8)
    // Некоторые телефоны дописывают в конец свои данные: если фильм уже весь на месте, это не беда.
    if (!TYPE.test(type) || length < header || at + length > size) return picture && frames
    if (type === 'mdat') frames = true
    if (type === 'moov') {
      if (length - header > MOOV_MAX) return false
      picture = hasPicture(await read(file, at + header, length - header))
    }
    at += length
  }
  return picture && frames
}

// Элемент WebM (EBML): номер и размер записаны числами переменной длины.
async function element(file: FileHandle, at: number) {
  const head = await read(file, at, 12)
  const width = (first: number | undefined) => (first ? Math.clz32(first) - 23 : 9)
  const idWidth = width(head[0])
  const sizeWidth = width(head[idWidth])
  if (idWidth > 4 || sizeWidth > 8 || head.length < idWidth + sizeWidth) return null
  const id = head.readUIntBE(0, idWidth)
  let value = BigInt((head[idWidth] ?? 0) & (0xff >> sizeWidth))
  for (let i = 1; i < sizeWidth; i++) value = (value << 8n) | BigInt(head[idWidth + i] ?? 0)
  // Все единицы — «размер неизвестен»: так пишет запись прямо с камеры.
  const unknown = value === (1n << BigInt(7 * sizeWidth)) - 1n
  return { id, start: at + idWidth + sizeWidth, length: unknown ? null : Number(value) }
}

const EBML = 0x1a45dfa3
const SEGMENT = 0x18538067
const TRACKS = 0x1654ae6b
const CLUSTER = 0x1f43b675

async function playableWebm(file: FileHandle, size: number): Promise<boolean> {
  const header = await element(file, 0)
  if (header?.id !== EBML || header.length === null) return false
  const segment = await element(file, header.start + header.length)
  if (segment?.id !== SEGMENT) return false
  let at = segment.start
  let tracks = false
  // До первых кадров: описание дорожек и сами кадры должны быть на месте.
  while (at < size) {
    const next = await element(file, at)
    if (!next) return false
    if (next.id === CLUSTER) return tracks
    if (next.length === null || next.start + next.length > size) return false
    if (next.id === TRACKS) tracks = true
    at = next.start + next.length
  }
  return false
}

export async function isPlayableVideo(path: string, type: 'mp4' | 'mov' | 'webm'): Promise<boolean> {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    return await (type === 'webm' ? playableWebm(file, size) : playableMp4(file, size))
  } finally {
    await file.close()
  }
}
