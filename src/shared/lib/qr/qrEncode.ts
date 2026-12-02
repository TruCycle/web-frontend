// Minimal QR Code encoder (ISO/IEC 18004): byte mode, error correction level M,
// versions 1-40. Encodes locally so a QR payload is never sent to a third-party
// image service. The repo's scanner (jsqr) only decodes, so it cannot be reused.

const eccCodewordsPerBlockM = [
  -1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26,
  26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
]
const eccBlocksM = [
  -1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16,
  17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
]
// Format-information bits for level M are 0b00.
const eccFormatBitsM = 0

export type QrMatrix = readonly (readonly boolean[])[]

function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const alignCount = Math.floor(version / 7) + 2
    result -= (25 * alignCount - 10) * alignCount - 55
    if (version >= 7) result -= 36
  }
  return result
}

function dataCodewords(version: number): number {
  return Math.floor(rawDataModules(version) / 8) - eccCodewordsPerBlockM[version] * eccBlocksM[version]
}

function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function reedSolomonDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < result.length) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

function reedSolomonRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0)
  for (const byte of data) {
    const factor = byte ^ (result.shift() as number)
    result.push(0)
    divisor.forEach((coefficient, index) => {
      result[index] ^= gfMultiply(coefficient, factor)
    })
  }
  return result
}

function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const size = version * 4 + 17
  const count = Math.floor(version / 7) + 2
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2
  const result = [6]
  for (let position = size - 7; result.length < count; position -= step) result.splice(1, 0, position)
  return result
}

const bit = (value: number, index: number): boolean => ((value >>> index) & 1) !== 0

function encodeData(bytes: Uint8Array): { version: number; codewords: number[] } {
  for (let version = 1; version <= 40; version++) {
    const countBits = version <= 9 ? 8 : 16
    const capacityBits = dataCodewords(version) * 8
    if (4 + countBits + bytes.length * 8 > capacityBits) continue
    const bits: number[] = []
    const append = (value: number, length: number) => {
      for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
    }
    append(0b0100, 4)
    append(bytes.length, countBits)
    bytes.forEach((byte) => append(byte, 8))
    append(0, Math.min(4, capacityBits - bits.length))
    append(0, (8 - (bits.length % 8)) % 8)
    const codewords: number[] = []
    for (let i = 0; i < bits.length; i += 8) {
      codewords.push(bits.slice(i, i + 8).reduce((total, value) => (total << 1) | value, 0))
    }
    for (let pad = 0xec; codewords.length < capacityBits / 8; pad ^= 0xec ^ 0x11) codewords.push(pad)
    return { version, codewords }
  }
  throw new RangeError('Data too long for a QR code')
}

function addErrorCorrection(version: number, data: readonly number[]): number[] {
  const blockCount = eccBlocksM[version]
  const eccLength = eccCodewordsPerBlockM[version]
  const rawCodewords = Math.floor(rawDataModules(version) / 8)
  const shortBlockCount = blockCount - (rawCodewords % blockCount)
  const shortBlockLength = Math.floor(rawCodewords / blockCount)
  const divisor = reedSolomonDivisor(eccLength)
  const blocks: number[][] = []
  for (let i = 0, offset = 0; i < blockCount; i++) {
    const block = data.slice(offset, offset + shortBlockLength - eccLength + (i < shortBlockCount ? 0 : 1))
    offset += block.length
    const ecc = reedSolomonRemainder(block, divisor)
    if (i < shortBlockCount) block.push(0)
    blocks.push(block.concat(ecc))
  }
  const result: number[] = []
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((block, j) => {
      if (i !== shortBlockLength - eccLength || j >= shortBlockCount) result.push(block[i])
    })
  }
  return result
}

class Grid {
  readonly version: number
  readonly size: number
  readonly modules: boolean[][]
  readonly reserved: boolean[][]

  constructor(version: number) {
    this.version = version
    this.size = version * 4 + 17
    this.modules = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
    this.reserved = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false))
  }

  setFunction(x: number, y: number, dark: boolean) {
    this.modules[y][x] = dark
    this.reserved[y][x] = true
  }

  drawFunctionPatterns() {
    const { size } = this
    for (let i = 0; i < size; i++) {
      this.setFunction(6, i, i % 2 === 0)
      this.setFunction(i, 6, i % 2 === 0)
    }
    for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const distance = Math.max(Math.abs(dx), Math.abs(dy))
          const xx = x + dx
          const yy = y + dy
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) this.setFunction(xx, yy, distance !== 2 && distance !== 4)
        }
      }
    }
    const positions = alignmentPositions(this.version)
    const last = positions.length - 1
    positions.forEach((px, i) => positions.forEach((py, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) this.setFunction(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }))
    this.drawFormatBits(0)
    this.drawVersion()
  }

  drawFormatBits(mask: number) {
    const { size } = this
    const data = (eccFormatBitsM << 3) | mask
    let remainder = data
    for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537)
    const bits = ((data << 10) | remainder) ^ 0x5412
    for (let i = 0; i <= 5; i++) this.setFunction(8, i, bit(bits, i))
    this.setFunction(8, 7, bit(bits, 6))
    this.setFunction(8, 8, bit(bits, 7))
    this.setFunction(7, 8, bit(bits, 8))
    for (let i = 9; i < 15; i++) this.setFunction(14 - i, 8, bit(bits, i))
    for (let i = 0; i < 8; i++) this.setFunction(size - 1 - i, 8, bit(bits, i))
    for (let i = 8; i < 15; i++) this.setFunction(8, size - 15 + i, bit(bits, i))
    this.setFunction(8, size - 8, true)
  }

  drawVersion() {
    if (this.version < 7) return
    let remainder = this.version
    for (let i = 0; i < 12; i++) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25)
    const bits = (this.version << 12) | remainder
    for (let i = 0; i < 18; i++) {
      const a = this.size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      this.setFunction(a, b, bit(bits, i))
      this.setFunction(b, a, bit(bits, i))
    }
  }

  drawCodewords(codewords: readonly number[]) {
    const { size } = this
    let index = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vertical = 0; vertical < size; vertical++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j
          const upward = ((right + 1) & 2) === 0
          const y = upward ? size - 1 - vertical : vertical
          if (!this.reserved[y][x] && index < codewords.length * 8) {
            this.modules[y][x] = bit(codewords[index >>> 3], 7 - (index & 7))
            index++
          }
        }
      }
    }
  }

  applyMask(mask: number) {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (this.reserved[y][x]) continue
        let flipModule: boolean
        switch (mask) {
          case 0: flipModule = (x + y) % 2 === 0; break
          case 1: flipModule = y % 2 === 0; break
          case 2: flipModule = x % 3 === 0; break
          case 3: flipModule = (x + y) % 3 === 0; break
          case 4: flipModule = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break
          case 5: flipModule = ((x * y) % 2) + ((x * y) % 3) === 0; break
          case 6: flipModule = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break
          default: flipModule = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break
        }
        if (flipModule) this.modules[y][x] = !this.modules[y][x]
      }
    }
  }

  // Standard penalty rules N1-N4, used only to pick the most readable mask.
  penalty(): number {
    const { size, modules } = this
    let score = 0
    const line = (read: (i: number) => boolean) => {
      let runColour = read(0)
      let runLength = 1
      for (let i = 1; i < size; i++) {
        if (read(i) === runColour) {
          runLength++
          if (runLength === 5) score += 3
          else if (runLength > 5) score++
        } else {
          runColour = read(i)
          runLength = 1
        }
      }
      const pattern = [true, false, true, true, true, false, true]
      for (let i = 0; i + 7 <= size; i++) {
        if (!pattern.every((value, k) => read(i + k) === value)) continue
        const lightBefore = [1, 2, 3, 4].every((k) => i - k < 0 || !read(i - k))
        const lightAfter = [0, 1, 2, 3].every((k) => i + 7 + k >= size || !read(i + 7 + k))
        if (lightBefore || lightAfter) score += 40
      }
    }
    for (let y = 0; y < size; y++) line((x) => modules[y][x])
    for (let x = 0; x < size; x++) line((y) => modules[y][x])
    let dark = 0
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (modules[y][x]) dark++
        if (x + 1 < size && y + 1 < size) {
          const colour = modules[y][x]
          if (colour === modules[y][x + 1] && colour === modules[y + 1][x] && colour === modules[y + 1][x + 1]) score += 3
        }
      }
    }
    const total = size * size
    score += Math.ceil(Math.abs(dark * 20 - total * 10) / total - 1) * 10
    return score
  }
}

/** `mask` (0-7) fixes the mask pattern; by default the lowest-penalty mask is used. */
export function encodeQr(text: string, options: { readonly mask?: number } = {}): QrMatrix {
  const { version, codewords } = encodeData(new TextEncoder().encode(text))
  const allCodewords = addErrorCorrection(version, codewords)
  let best: { score: number; modules: boolean[][] } | null = null
  const masks = options.mask === undefined ? [0, 1, 2, 3, 4, 5, 6, 7] : [options.mask]
  for (const mask of masks) {
    const grid = new Grid(version)
    grid.drawFunctionPatterns()
    grid.drawCodewords(allCodewords)
    grid.applyMask(mask)
    grid.drawFormatBits(mask)
    const score = grid.penalty()
    if (!best || score < best.score) best = { score, modules: grid.modules }
  }
  return (best as { modules: boolean[][] }).modules
}

/** SVG markup with a 4-module quiet zone, suitable for an <img> data URL. */
export function qrSvg(text: string): string {
  const matrix = encodeQr(text)
  const border = 4
  const dimension = matrix.length + border * 2
  let path = ''
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) path += `M${x + border},${y + border}h1v1h-1z`
  }))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimension} ${dimension}" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
}

export function qrSvgDataUrl(text: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg(text))
}
