import type { BufferGeometry, Vector3 } from 'three'
import { heading, mix, shade, v, type Detail } from './builder'
import { GOLDEN, Kit, UP, type Pair } from './kit'
import { frond } from './models'

type Make = (detail: Detail) => BufferGeometry
const c = (hex: string) => mix(hex, hex, 0)
type At = (t: number) => Vector3

/** A flower spike up the top of a stem: `each` draws one flower, given its place, its way out and its size (1 at the bottom). */
function spike(k: Kit, at: At, o: { from: number; flowers: number; width: number; colours: Pair; oneSided?: boolean }, each: (p: Vector3, out: Vector3, size: number) => void): void {
  const [low, top] = [at(o.from), at(1)]
  const dir = top.clone().sub(low)
  if (k.d === 2) return k.spindle(low, dir.clone().normalize(), dir.length() * 1.04, o.width * 0.5, mix(o.colours[0], o.colours[1], 0.5), 3, 0.3)
  const n = k.pick(o.flowers, Math.ceil(o.flowers * 0.5), 0)
  for (let i = 0; i < n; i++) {
    const t = i / n
    const out = o.oneSided ? heading(0.6 + 1.5 * Math.sin(i * GOLDEN)) : heading(i * GOLDEN)
    each(at(o.from + (1 - o.from) * t), out, (1 - 0.72 * t) * k.pick(1, 1.35, 1))
  }
}

/** Leaves up a stem. */
function stemLeaves(k: Kit, at: At, from: number, to: number, count: number, length: number, width: number, colours: Pair): void {
  const n = k.pick(count, Math.ceil(count * 0.6), 2)
  for (let i = 0; i < n; i++) {
    const t = from + (to - from) * (i / n)
    const out = heading(i * GOLDEN + 1)
    const n2 = out.clone().multiplyScalar(0.4).add(UP).normalize()
    k.leaf(at(t), out.clone().add(v(0, 0.35, 0)).normalize(), n2, length * (1.1 - 0.5 * t) * k.pick(1, 1.25, 1.8), width, mix(colours[0], colours[1], k.r()))
  }
}

export const geranium: Make = (d) => {
  const k = new Kit(401, d)
  k.mound(130, 0.29, 0.3, { size: 0.056, points: 7, cut: 0.42, colours: ['#3f7a3a', '#74a350'], core: '#2f5a2d' })
  k.stalks(46, { height: 0.42, foot: 0.12, lean: 0.2, thick: 0.002, colour: '#6d9150', most: 28 }, (p, dir) => k.bloom(p, dir.lerp(UP, 0.5).normalize(), 0.052, { petals: 5, wide: 0.95, open: 0.9, colours: ['#5a55c4', '#8d8ae8'], eye: '#e9e4f6' }))
  return k.finish(0.45, 0.6)
}

export const foxglove: Make = (d) => {
  const k = new Kit(402, d)
  k.straps(20, 0.03, { length: 0.26, width: 0.1, rise: [0.35, 0.8], droop: [0.25, 0.5], profile: 1, colours: ['#55803f', '#87a865'] })
  k.stalks(5, { height: 1.45, foot: 0.06, lean: 0.07, thick: 0.008, colour: '#7d9a58' }, (_p, _dir, at) => {
    stemLeaves(k, at, 0.1, 0.4, 8, 0.15, 0.4, ['#55803f', '#87a865'])
    spike(k, at, { from: 0.42, flowers: 46, width: 0.11, colours: ['#b0407f', '#dd8bbd'], oneSided: true }, (p, out, s) => k.bell(p, out.clone().add(v(0, -0.75, 0)).normalize(), 0.062 * s, 0.018 * s, mix('#b0407f', '#cf6ba6', k.r()), c('#f0c3dc')))
  })
  return k.finish(1.5, 0.5)
}

export const delphinium: Make = (d) => {
  const k = new Kit(403, d)
  k.mound(60, 0.27, 0.5, { size: 0.085, points: 5, cut: 0.35, colours: ['#4a7d3d', '#7aa552'], core: '#36602f' })
  k.stalks(7, { height: 1.7, foot: 0.08, lean: 0.13, thick: 0.009, colour: '#6f9550' }, (_p, _dir, at) => {
    stemLeaves(k, at, 0.2, 0.5, 9, 0.12, 0.6, ['#4a7d3d', '#7aa552'])
    spike(k, at, { from: 0.5, flowers: 58, width: 0.12, colours: ['#2f49b8', '#6f8de8'] }, (p, out, s) => k.bloom(p.clone().addScaledVector(out, 0.03 * s), out.clone().add(v(0, 0.15, 0)).normalize(), 0.066 * s, { petals: 5, wide: 0.9, colours: ['#2f49b8', '#6485ea'], eye: '#f3efe2', eyeSize: 0.2 }))
  })
  return k.finish(1.7, 0.6)
}

export const lupin: Make = (d) => {
  const k = new Kit(404, d)
  k.mound(75, 0.34, 0.5, { size: 0.09, points: 9, cut: 0.22, colours: ['#4d8240', '#82ac58'], core: '#355f30' })
  k.stalks(9, { height: 0.95, foot: 0.1, lean: 0.2, thick: 0.007, colour: '#6f9550' }, (_p, _dir, at, i) => {
    const colours: Pair = i % 3 === 0 ? ['#c8487c', '#f2a6c1'] : ['#6547b2', '#b19ae6']
    spike(k, at, { from: 0.48, flowers: 78, width: 0.085, colours }, (p, out, s) => k.spindle(p, out.clone().add(v(0, 0.55, 0)).normalize(), 0.038 * s, 0.012 * s, mix(colours[0], colours[1], k.r()), k.pick(4, 3, 3)))
  })
  return k.finish(1, 0.75)
}

export const peony: Make = (d) => {
  const k = new Kit(405, d)
  k.mound(120, 0.42, 0.62, { size: 0.105, points: 5, cut: 0.24, colours: ['#33622f', '#5d8b41'], core: '#264a26' })
  k.stalks(15, { height: 0.82, foot: 0.12, lean: 0.27, thick: 0.005, colour: '#6d8f4c', most: 12 }, (p, dir) => k.bloom(p, dir.lerp(UP, 0.4).normalize(), 0.15, { petals: 9, rings: 5, open: 0.7, wide: 1.1, colours: ['#d9608f', '#f9c9d9'] }))
  return k.finish(0.85, 0.9)
}

/** Daisies on stems over leaves, with petals flat or swept back round a raised eye. */
const daisies = (seed: number, d: Detail, o: { height: number; spread: number; stems: number; size: number; petals: number; colours: Pair; eye: string; eyeSize: number; leaves: Pair; core: string; swept?: number }): BufferGeometry => {
  const k = new Kit(seed, d)
  const r = o.spread / 2
  k.crown([{ at: v(0, o.height * 0.2, 0), wide: r * 0.8, tall: o.height * 0.3 }], { count: 800, length: 0.11, width: 0.32, colours: o.leaves, core: o.core, droop: 0.1 })
  k.stalks(o.stems, { height: o.height, foot: r * 0.45, lean: r * 0.5, thick: 0.004, colour: o.leaves[0], most: 30, vary: 0.35 }, (p, dir, at) => {
    stemLeaves(k, at, 0.35, 0.75, 4, 0.09, 0.3, o.leaves)
    const axis = dir.lerp(UP, 0.4).add(k.jitter(0.2)).normalize()
    if (o.swept !== undefined && d < 2) {
      for (let i = 0; i < k.pick(o.petals, 8, 0); i++) {
        const out = heading((i / k.pick(o.petals, 8, 1)) * Math.PI * 2)
        k.leaf(p, out.add(v(0, -o.swept, 0)).normalize(), axis, o.size / 2, k.pick(0.36, 0.6, 1), mix(o.colours[0], o.colours[1], k.r()))
      }
      k.spindle(p.clone().addScaledVector(axis, -0.006), axis, o.size * o.eyeSize * 0.8, o.size * o.eyeSize * 0.6, c(o.eye), k.pick(8, 5, 3), 0.35, 0.5)
    } else k.bloom(p, axis, o.size, { petals: o.petals, open: 0.95, wide: 0.95, pointed: true, colours: o.colours, eye: o.eye, eyeSize: o.eyeSize })
  })
  return k.finish(o.height, o.spread)
}
export const echinacea: Make = (d) => daisies(406, d, { height: 0.9, spread: 0.5, stems: 20, size: 0.1, petals: 14, colours: ['#c2538f', '#e79ac0'], eye: '#a4501f', eyeSize: 0.38, leaves: ['#45743a', '#73994e'], core: '#33582f', swept: 0.35 })
export const rudbeckia: Make = (d) => daisies(407, d, { height: 0.7, spread: 0.55, stems: 34, size: 0.1, petals: 13, colours: ['#e39a12', '#fbc832'], eye: '#33201a', eyeSize: 0.26, leaves: ['#42713a', '#6d964b'], core: '#30552d' })
export const aster: Make = (d) => daisies(408, d, { height: 0.75, spread: 0.6, stems: 90, size: 0.062, petals: 14, colours: ['#7d5fc4', '#b7a0ea'], eye: '#e7b62e', eyeSize: 0.28, leaves: ['#48733f', '#749a55'], core: '#355a31' })

export const penstemon: Make = (d) => {
  const k = new Kit(409, d)
  k.crown([{ at: v(0, 0.16, 0), wide: 0.2, tall: 0.2 }], { count: 900, length: 0.09, width: 0.24, colours: ['#44753c', '#7aa055'], core: '#33592f', droop: 0 })
  k.stalks(20, { height: 0.75, foot: 0.1, lean: 0.14, thick: 0.004, colour: '#6f9150' }, (_p, _dir, at) => {
    stemLeaves(k, at, 0.2, 0.5, 6, 0.08, 0.26, ['#44753c', '#7aa055'])
    spike(k, at, { from: 0.48, flowers: 20, width: 0.075, colours: ['#b3254f', '#e8708c'] }, (p, out, s) => k.bell(p, out.clone().add(v(0, -0.25, 0)).normalize(), 0.045 * s, 0.013 * s, mix('#b3254f', '#d64f74', k.r()), c('#f7d3da')))
  })
  return k.finish(0.75, 0.5)
}

export const salvia: Make = (d) => {
  const k = new Kit(410, d)
  k.crown([{ at: v(0, 0.13, 0), wide: 0.21, tall: 0.17 }], { count: 1200, length: 0.065, width: 0.4, colours: ['#527a48', '#82a267'], core: '#3b5d36', droop: 0 })
  k.stalks(46, { height: 0.6, foot: 0.13, lean: 0.14, thick: 0.0028, colour: '#6d5a78', most: 24 }, (p, dir, at) => k.head(at(0.45), dir, p.distanceTo(at(0.45)), 0.013, ['#42278f', '#7f58d0'], { florets: 44, taper: 0.7, bit: 0.014 }))
  return k.finish(0.6, 0.5)
}

export const heuchera: Make = (d) => {
  const k = new Kit(411, d)
  k.mound(140, 0.22, 0.22, { size: 0.052, points: 7, cut: 0.82, colours: ['#4d1d33', '#8a3a52'], core: '#34131f' })
  k.stalks(13, { height: 0.5, foot: 0.06, lean: 0.12, thick: 0.002, colour: '#7a3a48' }, (_p, _dir, at) => {
    for (let i = 0; i < k.pick(26, 12, 4); i++) {
      const p = at(0.58 + 0.42 * (i / k.pick(26, 12, 4))).add(heading(i * GOLDEN).multiplyScalar(k.r(0.004, 0.018)))
      if (d === 0) k.bell(p, v(0, -1, 0), 0.01, 0.004, mix('#e8b9bf', '#fbeae6', k.r()))
      else k.card(p, heading(i * GOLDEN), k.pick(0, 0.016, 0.03), c('#f0cfd0'))
    }
  })
  return k.finish(0.5, 0.45)
}

export const sedum: Make = (d) => {
  const k = new Kit(412, d)
  k.stalks(26, { height: 0.42, foot: 0.1, lean: 0.15, thick: 0.006, colour: '#93ad7c', most: 22 }, (p, dir, at) => {
    const n = k.pick(16, 9, 3)
    for (let i = 0; i < n; i++) k.leaf(at(0.12 + 0.8 * (i / n)), heading(i * GOLDEN).add(v(0, 0.5, 0)).normalize(), heading(i * GOLDEN).multiplyScalar(0.4).add(UP).normalize(), k.pick(0.082, 0.095, 0.14), 0.62, mix('#7f9f70', '#afc79a', k.r()))
    // A flat plate of tiny stars.
    k.head(p.addScaledVector(dir, -0.012), dir.lerp(UP, 0.6).normalize(), 0.035, 0.07, ['#b04a68', '#e59aa8'], { florets: 90, bit: 0.017 })
  })
  return k.finish(0.45, 0.5)
}

export const agapanthus: Make = (d) => {
  const k = new Kit(413, d)
  k.straps(56, 0.07, { length: 0.46, width: 0.03, rise: [0.84, 0.97], droop: [0.25, 0.75], colours: ['#3f7a3c', '#74a550'] })
  k.stalks(9, { height: 0.88, foot: 0.08, lean: 0.16, thick: 0.006, colour: '#6b9650' }, (p, dir) => globe(k, p, dir, 0.085, k.pick(38, 20, 0), 0.036, ['#3f5fc6', '#8fa8ee'], -0.35))
  return k.finish(0.95, 0.6)
}

/** Flowers on fine stalks out from one point: a ball, or only the upper part of one when `lowest` is above -1. */
function globe(k: Kit, at: Vector3, dir: Vector3, radius: number, flowers: number, size: number, colours: Pair, lowest: number): void {
  if (k.d === 2) return k.ball(at.clone().addScaledVector(dir, radius * 0.25), radius * 1.1, mix(colours[0], colours[1], 0.5))
  for (let i = 0; i < flowers; i++) {
    const y = 1 - (1 - lowest) * ((i + 0.5) / flowers)
    const out = heading(i * GOLDEN).multiplyScalar(Math.sqrt(1 - y * y)).add(v(0, y, 0))
    const p = at.clone().addScaledVector(out, radius * k.r(0.85, 1.05))
    const side = v(-out.z, 0, out.x).normalize().multiplyScalar(0.0012)
    if (k.d === 0) k.triangle(at.clone().add(side), at.clone().sub(side), p, out, c('#8a9a78'))
    k.bloom(p, out, size * k.pick(1, 1.4, 1), { petals: 6, open: 0.7, wide: 0.7, pointed: true, colours })
  }
}

export const crocosmia: Make = (d) => {
  const k = new Kit(414, d)
  k.straps(46, 0.09, { length: 0.74, width: 0.03, rise: [0.92, 0.99], droop: [0.12, 0.4], profile: 1, colours: ['#4a8038', '#83ab4b'] })
  k.stalks(13, { height: 0.9, foot: 0.08, lean: 0.26, thick: 0.003, colour: '#7a5a34' }, (p, dir, at, i) => {
    const out = v(dir.x, 0, dir.z).normalize()
    // The end of the stem arches over, with flowers along the top of it.
    const n = k.pick(15, 9, 3)
    const over = (t: number) => p.clone().addScaledVector(out, 0.2 * t).add(v(0, 0.05 * Math.sin(Math.PI * t), 0))
    if (d < 2) k.stem([p, over(0.5), over(1)], 0.0022, 0.001, '#7a5a34', 3)
    for (let j = 0; j < n; j++) {
      const f = over(j / n)
      const way = v(-out.z, 0, out.x).multiplyScalar(j % 2 === 0 ? 0.7 : -0.7).addScaledVector(out, 0.35).add(UP).normalize()
      const s = 1 - 0.5 * (j / n)
      if (d === 2) k.card(f, way, 0.075, c('#dd3d1c'))
      else {
        k.bell(f, way, 0.034 * s, 0.007, mix('#c8321a', '#ee6a24', k.r()))
        k.bloom(f.clone().addScaledVector(way, 0.026 * s), way, 0.046 * s, { petals: 6, open: 0.6, wide: 0.6, pointed: true, colours: ['#cf2f18', '#f2702a'] })
      }
    }
    if (i < 0) at(0)
  })
  return k.finish(0.95, 0.7)
}

export const hellebore: Make = (d) => {
  const k = new Kit(415, d)
  k.mound(46, 0.24, 0.27, { size: 0.105, points: 7, cut: 0.2, colours: ['#2f5a34', '#557f47'], core: '#264529' })
  k.stalks(18, { height: 0.4, foot: 0.08, lean: 0.17, thick: 0.004, colour: '#7f9a5c', most: 14, vary: 0.25 }, (p, dir) => {
    // The flowers nod outwards.
    const face = v(dir.x, 0, dir.z).normalize().add(v(0, 0.35, 0)).add(k.jitter(0.25)).normalize()
    k.bloom(p, face, 0.075, { petals: 5, open: 0.8, wide: 1, colours: ['#8d3f63', '#e6c0cc'], eye: '#dfe08a', eyeSize: 0.26 })
  })
  return k.finish(0.42, 0.5)
}

export const daffodil: Make = (d) => {
  const k = new Kit(501, d)
  k.straps(42, 0.07, { length: 0.33, width: 0.014, rise: [0.95, 0.995], droop: [0.05, 0.3], colours: ['#4a8048', '#83ad6a'] })
  k.stalks(13, { height: 0.38, foot: 0.09, lean: 0.05, thick: 0.004, colour: '#6d9a52', vary: 0.12 }, (p, _dir, _at, i) => {
    const face = heading(i * 1.9).add(v(0, 0.12, 0)).normalize()
    if (d === 2) return k.card(p, face.lerp(UP, 0.3).normalize(), 0.085, c('#f4cf2b'))
    k.bloom(p, face, 0.085, { petals: 6, open: 0.95, wide: 0.85, pointed: true, colours: ['#f2cb1e', '#fbe45a'] })
    k.bell(p, face, 0.036, 0.015, c('#eda419'), c('#f7bb2c'))
  })
  return k.finish(0.4, 0.4)
}

export const tulip: Make = (d) => {
  const k = new Kit(502, d)
  k.straps(26, 0.07, { length: 0.23, width: 0.036, rise: [0.91, 0.98], droop: [0.1, 0.4], profile: 1, colours: ['#6a9668', '#9dbd8c'] })
  k.stalks(12, { height: 0.42, foot: 0.1, lean: 0.035, thick: 0.004, colour: '#7fa565', vary: 0.12 }, (p, dir, _at, i) => {
    const colours: Pair = i % 3 === 0 ? ['#d8a021', '#f7d24a'] : ['#b81f2e', '#e8505a']
    if (d === 2) return k.spindle(p, UP, 0.065, 0.026, c(colours[1]), 3)
    const cup = [0, 0.18, 0.62, 1]
    const wide = [0.006, 0.021, 0.024, 0.017]
    k.tube(cup.map((t) => p.clone().addScaledVector(dir, 0.052 * t)), wide, k.pick(8, 5, 3), (ring, i2) => shade(mix(colours[0], colours[1], ring / 3), i2 % 2 === 0 ? 0.015 : -0.02))
    for (let j = 0; j < k.pick(6, 3, 0); j++) {
      // Six upright petals, overlapping, with their tips just apart.
      const out = heading((j / k.pick(6, 3, 1)) * Math.PI * 2)
      const side = v(-out.z, 0, out.x).multiplyScalar(k.pick(0.015, 0.02, 0))
      const [foot, mid, tip] = [p.clone(), p.clone().addScaledVector(out, 0.023).add(v(0, 0.03, 0)), p.clone().addScaledVector(out, 0.017).add(v(0, 0.062, 0))]
      const [a, b] = [mid.clone().add(side), mid.clone().sub(side)]
      const n = out.clone().add(v(0, 0.3, 0)).normalize()
      const [low, high] = [mix(colours[0], colours[1], 0.2), mix(colours[0], colours[1], j % 2 === 0 ? 0.75 : 1)]
      k.triangle(foot, a, b, n, low, high)
      k.triangle(a, b, tip, n, high, shade(high, 0.05))
    }
  })
  return k.finish(0.48, 0.38)
}

export const allium: Make = (d) => {
  const k = new Kit(503, d)
  k.straps(22, 0.06, { length: 0.27, width: 0.032, rise: [0.75, 0.9], droop: [0.4, 0.8], colours: ['#5d8c4f', '#93b274'] })
  k.stalks(7, { height: 0.85, foot: 0.09, lean: 0.06, thick: 0.005, colour: '#7f9f62' }, (p, dir) => globe(k, p, dir, 0.052, k.pick(80, 44, 0), 0.027, ['#7a3aa6', '#b983dc'], -1))
  return k.finish(0.9, 0.5)
}

export const featherGrass: Make = (d) => {
  const k = new Kit(601, d)
  // Hair-fine leaves, each drawn as one long sliver bent once, under a haze of pale plumes.
  const hair = (count: number, length: number, width: number, rise: number, colours: Pair, tips: string): void => {
    const n = k.pick(count, Math.ceil(count * 0.35), Math.ceil(count * 0.075))
    const w = width * Math.min(9, count / n) ** 0.85
    for (let i = 0; i < n; i++) {
      const f = Math.sqrt((i + 0.5) / n)
      const out = heading(i * GOLDEN + k.r(-0.4, 0.4))
      const l = length * k.r(0.75, 1.05)
      const base = out.clone().multiplyScalar(0.05 * f)
      const mid = base.clone().addScaledVector(out, l * 0.19 * f).add(v(0, l * rise * (0.6 - 0.08 * f), 0))
      const end = base.clone().addScaledVector(out, l * (0.42 * f + 0.05)).add(v(0, l * rise * (1 - 0.5 * f), 0))
      const side = heading(k.r(0, 6.3)).multiplyScalar(w)
      const n2 = out.clone().multiplyScalar(0.5).add(UP).normalize()
      const col = mix(colours[0], colours[1], k.r())
      k.triangle(base.clone().add(side), base.clone().sub(side), mid, n2, shade(col, -0.08), col)
      k.triangle(mid.clone().add(side), mid.clone().sub(side), end, n2, col, mix(tips, tips, 0))
      k.triangle(base.clone().add(side), mid.clone().add(side), mid.clone().sub(side), n2, shade(col, -0.05), col)
    }
  }
  hair(1100, 0.5, 0.0017, 0.95, ['#7f9a4a', '#b3bd6a'], '#cfc98a')
  hair(620, 0.66, 0.0022, 0.98, ['#b9b272', '#dccf9a'], '#f1e6c2')
  return k.finish(0.6, 0.6)
}

export const maleFern: Make = (d) => {
  const k = new Kit(602, d)
  const rings: [number, number, number, number][] = [[9, 0.62, 1.15, 0.55], [8, 0.66, 1.65, 0.7], [5, 0.62, 2.3, 0.85]]
  for (const [count, length, lift, droop] of rings) {
    const n = k.pick(count, count, Math.ceil(count * 0.8))
    for (let i = 0; i < n; i++) frond(k, k.r, d, 0, (i / n) * Math.PI * 2 + lift + k.r(-0.12, 0.12), length * k.r(0.88, 1.05), lift, droop, mix('#3f7a35', '#77a648', k.r()))
  }
  return k.finish(0.9, 1.05)
}
