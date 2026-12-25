import { BoxGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three'

/** One brick with its mortar, in metres, and how many fit across and up the repeating picture. */
const BRICK = { width: 0.225, height: 0.075 }
const ACROSS = 8
const COURSES = 16
/** Texels per brick with its mortar. */
const W = 64
const H = 16
const MORTAR = 2

const RED: [number, number, number] = [172, 82, 60]
const JOINT: [number, number, number] = [196, 184, 168]

/** A repeatable number from 0 to 1 for a pair. */
const noise = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/** The colour at a texel: rows of bricks, each row shifted half a brick, every brick its own shade of red. */
function brickAt(x: number, y: number): [number, number, number] {
  const course = Math.floor(y / H)
  const shifted = (x + (course % 2) * (W / 2)) % (ACROSS * W)
  if (y % H < MORTAR || shifted % W < MORTAR) return JOINT.map((c) => c - 14 * noise(x, y)) as [number, number, number]
  const brick = Math.floor(shifted / W)
  const shade = 0.86 + 0.26 * noise(brick + 1, course + 1)
  const warm = 10 * (noise(brick + 9, course + 4) - 0.5)
  const grain = 0.94 + 0.12 * noise(x, y)
  return [RED[0] * shade * grain + warm, RED[1] * shade * grain, RED[2] * shade * grain - warm / 2]
}

let made: DataTexture | undefined

/** Red brickwork, made once and shared. Texture coordinates are in metres. */
export function brickTexture(): DataTexture {
  if (made !== undefined) return made
  const width = ACROSS * W
  const height = COURSES * H
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...brickAt(x, y).map((c) => Math.min(255, Math.max(0, Math.round(c)))), 255], (y * width + x) * 4)
  }
  const t = new DataTexture(data, width, height, RGBAFormat)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(1 / (ACROSS * BRICK.width), 1 / (COURSES * BRICK.height))
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  made = t
  return t
}

/** A box with texture coordinates in metres on every face, so bricks keep their size whatever the size of the box. */
export function metricBox(width: number, height: number, depth: number): BoxGeometry {
  const g = new BoxGeometry(width, height, depth)
  const uv = g.getAttribute('uv')
  // Four corners a face, in the order +x, -x, +y, -y, +z, -z.
  const sizes = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]]
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = sizes[Math.floor(i / 4)]
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
  }
  return g
}
