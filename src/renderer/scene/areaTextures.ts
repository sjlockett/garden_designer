import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three'

/** Brightness (0-1) at texel (x, y) of a `size` square, tinted by the material's colour. */
type Pattern = { size: number; metres: number; at(x: number, y: number): number }

/** A repeatable speckle for texel (x, y). */
const speckle = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

const PATTERNS = {
  /** Paving slabs 0.6 m square with darker joints. */
  slabs: { size: 64, metres: 0.6, at: (x, y) => (x < 2 || y < 2 ? 0.72 : 0.97 + 0.03 * speckle(x, y)) },
  /** Boards 0.15 m wide with dark gaps, two shades in turn. */
  boards: { size: 64, metres: 0.3, at: (_x, y) => (y % 32 < 3 ? 0.55 : y < 32 ? 1 : 0.93) },
  stones: { size: 64, metres: 0.8, at: (x, y) => 0.78 + 0.22 * speckle(x, y) },
  soil: { size: 64, metres: 0.8, at: (x, y) => 0.86 + 0.14 * speckle(x, y) }
} satisfies Record<string, Pattern>

export type PatternName = keyof typeof PATTERNS

const made = new Map<PatternName, DataTexture>()

/** The texture for `name`, made once and shared. Texture coordinates are in metres. */
export function areaTexture(name: PatternName): DataTexture {
  const existing = made.get(name)
  if (existing !== undefined) return existing
  const { size, metres, at }: Pattern = PATTERNS[name]
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.round(at(x, y) * 255)
      data.set([v, v, v, 255], (y * size + x) * 4)
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(1 / metres, 1 / metres)
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  made.set(name, t)
  return t
}
