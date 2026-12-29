import { mkdir, statfs } from 'node:fs/promises'

// Свободное место на диске, где лежат загрузки.
export async function freeBytes(directory: string): Promise<number> {
  await mkdir(directory, { recursive: true })
  const { bavail, bsize } = await statfs(directory)
  return bavail * bsize
}
