// SHA-256 своими силами: crypto.subtle не работает по http с телефона в локальной сети и медленнее для мелких строк.
const K = new Uint32Array(64)
const H = new Uint32Array(8)
{
  const primes: number[] = []
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n)
  const frac = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0
  primes.forEach((p, i) => (K[i] = frac(Math.cbrt(p))))
  primes.slice(0, 8).forEach((p, i) => (H[i] = frac(Math.sqrt(p))))
}
const W = new Uint32Array(64)
const encoder = new TextEncoder()
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))

export function sha256(text: string): Uint32Array {
  const bytes = encoder.encode(text)
  const size = ((bytes.length + 72) >> 6) << 6
  const data = new DataView(new ArrayBuffer(size))
  bytes.forEach((byte, i) => data.setUint8(i, byte))
  data.setUint8(bytes.length, 0x80)
  data.setUint32(size - 4, bytes.length * 8)
  const state = H.slice()
  for (let block = 0; block < size; block += 64) {
    for (let i = 0; i < 16; i++) W[i] = data.getUint32(block + i * 4)
    for (let i = 16; i < 64; i++) {
      const x = W[i - 15] as number
      const y = W[i - 2] as number
      W[i] =
        (W[i - 16] as number) + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + (W[i - 7] as number) + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))
    }
    let [a, b, c, d, e, f, g, h] = state as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + (K[i] as number) + (W[i] as number)) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    ;[a, b, c, d, e, f, g, h].forEach((value, i) => (state[i] = (state[i] as number) + value))
  }
  return state
}

// Число нулевых бит в начале хэша; задача решается перебором.
const leading = (hash: Uint32Array) => {
  let bits = 0
  for (const word of hash) {
    if (word) return bits + Math.clz32(word)
    bits += 32
  }
  return bits
}

export async function solve(challenge: string, bits: number): Promise<string> {
  for (let nonce = 0; ; nonce++) {
    if (leading(sha256(`${challenge}:${nonce}`)) >= bits) return String(nonce)
    // Уступаем браузеру, чтобы экран не замирал на слабом телефоне.
    if (nonce % 2000 === 1999) await new Promise((resolve) => setTimeout(resolve))
  }
}
