import type { BufferGeometry } from 'three'
import { Faces, type V3 } from './areaMesh'

/*
 * Reeds and lily pads, each filling a unit box centred on the origin (x and z -0.5 to 0.5, y -0.5 to 0.5), with their
 * own colours. Drawn two-sided.
 */

const TURN = Math.PI * 2
/** The golden angle spreads points evenly round a circle. */
const GOLDEN = 2.399963

/** A clump of thin blades, some with a brown seed head. */
export function reedGeometry(): BufferGeometry {
  const faces = new Faces()
  const BLADES = 14
  for (let i = 0; i < BLADES; i++) {
    const a = i * GOLDEN
    const r = 0.32 * Math.sqrt((i + 0.5) / BLADES)
    const x = r * Math.cos(a)
    const z = r * Math.sin(a)
    const headed = i % 4 === 1
    const height = headed ? 0.95 : 0.65 + 0.35 * (((i * 7) % 10) / 10)
    const spike = (from: number, to: number, w: number, w1: number, lean0: number, lean1: number, colour: V3) => {
      const at = (k: number, y: number, half: number, lean: number): V3 => {
        const t = a + (k / 3) * TURN
        return [x * (1 + lean) + half * Math.cos(t), y - 0.5, z * (1 + lean) + half * Math.sin(t)]
      }
      for (let k = 0; k < 3; k++) {
        const mid = a + ((k + 0.5) / 3) * TURN
        faces.add([at(k, from, w, lean0), at(k + 1, from, w, lean0), at(k + 1, to, w1, lean1), at(k, to, w1, lean1)], [Math.cos(mid), 0.1, Math.sin(mid)], colour)
      }
    }
    const green = 0.8 + 0.2 * ((i % 3) / 2)
    spike(0, height, 0.028, 0.006, 0, 0.45, [0.3 * green, 0.5 * green, 0.16 * green])
    if (headed) spike(height * 0.78, height * 0.95, 0.035, 0.03, 0.35, 0.43, [0.27, 0.13, 0.05])
  }
  return faces.build()
}

/** Round pads with a notch, and one pale pink flower. */
export function lilyGeometry(): BufferGeometry {
  const faces = new Faces()
  const pads: [number, number, number][] = [[-0.2, -0.18, 0.22], [0.2, -0.24, 0.18], [0.27, 0.13, 0.21], [-0.05, 0.27, 0.2], [-0.33, 0.12, 0.14]]
  const SIDES = 10
  pads.forEach(([x, z, r], i) => {
    const turn = i * GOLDEN
    // Pads sit a hair apart, so overlapping ones don't flicker.
    const y = -0.45 + 0.03 * i
    const rim = Array.from({ length: SIDES + 1 }, (_, k): V3 => {
      const t = turn + 0.25 + (k / SIDES) * (TURN - 0.5)
      return [x + r * Math.cos(t), y, z + r * Math.sin(t)]
    })
    const shade = 0.85 + 0.15 * (i % 2)
    for (let k = 0; k < SIDES; k++) faces.add([[x, y, z], rim[k], rim[k + 1]], [0, 1, 0], [0.16 * shade, 0.4 * shade, 0.13 * shade])
  })
  const PETALS = 7
  for (let k = 0; k < PETALS; k++) {
    const t = (k / PETALS) * TURN
    const p = (r: number, a: number, y: number): V3 => [0.02 + r * Math.cos(a), y, r * Math.sin(a)]
    faces.add([p(0, t, -0.25), p(0.08, t - 0.4, 0), p(0.12, t, 0.5), p(0.08, t + 0.4, 0)], [0, 1, 0], k % 2 === 0 ? [0.95, 0.72, 0.8] : [0.97, 0.85, 0.88])
  }
  return faces.build()
}
