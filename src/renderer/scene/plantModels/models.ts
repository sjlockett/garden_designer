import { Vector3, type BufferGeometry, type Color } from 'three'
import { heading, mix, ModelBuilder, rng, shade, v, type Detail } from './builder'

const UP = v(0, 1, 0)

// The lighter versions have fewer, larger leaves covering about the same area, so a plant keeps its look and colour.

/** Silver birch: three white, dark-banded stems with airy, drooping foliage. About 6 m tall. */
export function birch(detail: Detail = 0): BufferGeometry {
  const m = new ModelBuilder()
  const r = rng(11)
  const RINGS = [22, 8, 3][detail]
  const twigs: { at: Vector3; dir: Vector3; size: number }[] = []
  const middle = v(0, 3.7, 0)

  for (let s = 0; s < 3; s++) {
    const way = heading(s * 2.1 + 0.4)
    const top = 5.9 - s * 0.55
    const bend = r(0, 6)
    const path = Array.from({ length: RINGS + 1 }, (_, i) => {
      const t = i / RINGS
      return way.clone().multiplyScalar(0.1 + 0.75 * t ** 0.8).add(v(0.07 * Math.sin(5 * t + bend), top * t, 0.07 * Math.cos(4 * t + bend)))
    })
    const thick = path.map((_, i) => 0.085 * (1 - i / RINGS) ** 0.8 + 0.008 + (i === 0 ? 0.03 : 0))
    const bark = path.map((_, i) => Array.from({ length: 8 }, () => (i / RINGS < 0.08 ? r(0.2, 0.7) : r(0, 0.08))))
    m.tube(path, thick, [8, 6, 4][detail], (i, k) => mix(mix('#fbf9f3', '#94806a', i / RINGS - 0.5), '#2e2a27', bark[i][k]))
    // The dark marks across the bark: short bands lying just off the stem, thinning out higher up.
    for (let k = 0; k < [46, 16, 0][detail]; k++) {
      const t = 0.03 + 0.72 * (k / [46, 16, 1][detail]) ** 1.25
      const i = Math.floor(t * RINGS)
      const f = t * RINGS - i
      const centre = path[i].clone().lerp(path[i + 1], f)
      const round = (thick[i] * (1 - f) + thick[i + 1] * f) * 1.02
      const [from, wide, tall] = [r(0, 6.3), r(0.4, 1.5), r(0.006, 0.02) * (1.2 - t) * [1, 1.6, 1][detail]]
      const at = (u: number, y: number) => centre.clone().addScaledVector(heading(from + wide * u), round).add(v(0, y, 0))
      m.surface([1, -1].map((e) => [0, 0.5, 1].map((u) => at(u, e * tall * (u === 0.5 ? 1 : 0.15)))), () => mix('#26211e', '#4a423c', 0.3), heading(from + wide / 2), 0.8)
    }

    for (let b = 0; b < 17; b++) {
      const t = 0.3 + 0.68 * (b / 16)
      const start = path[Math.floor(t * RINGS)]
      const out = heading(b * 2.4 + s + r(-0.3, 0.3)).lerp(way, 0.25).normalize()
      const reach = (1.45 * (1 - t) ** 0.7 + 0.28) * r(0.8, 1.1)
      // Up and out, then hanging at the tip.
      const branch = Array.from({ length: 7 }, (_, i) => {
        const u = i / 6
        return start.clone().addScaledVector(out, reach * u).add(v(0, reach * (0.95 * u - 1.05 * u ** 2.4), 0))
      })
      const drawn = detail === 0 ? branch : [branch[0], branch[2], branch[4]]
      if (detail < 2) m.tube(drawn, drawn.map((_, i) => 0.02 * (1 - i / drawn.length) * (1.2 - t) + 0.004), [4, 3, 3][detail], () => mix('#6d5646', '#4a3b32', t))
      for (let i = 2; i < 7; i++) {
        const count = i === 6 ? 4 : 3
        for (let k = 0; k < count; k++) {
          const dir = out.clone().applyAxisAngle(UP, r(-1.3, 1.3)).multiplyScalar(0.55).add(v(0, r(-0.9, 0.1), 0))
          twigs.push({ at: branch[i], dir: dir.normalize(), size: r(0.3, 0.55) })
        }
      }
    }
  }

  const LEAVES = [11, 3, 1][detail]
  const grow = [1, 1.75, 5.2][detail]
  for (const [index, { at, dir, size }] of twigs.entries()) {
    // Far away, one large leaf stands for four twigs.
    if (detail === 2 && index % 4 !== 0) continue
    const tone = r(-0.05, 0.05)
    for (let k = 0; k < LEAVES; k++) {
      const p = at.clone().addScaledVector(dir, size * (LEAVES === 1 ? 0.5 : k / (LEAVES - 1))).add(v(r(-0.07, 0.07), r(-0.06, 0.06), r(-0.07, 0.07)))
      const down = v(r(-0.6, 0.6), -1, r(-0.6, 0.6)).normalize()
      const side = heading(r(0, 6.3))
      const l = r(0.065, 0.095) * grow
      const n = p.clone().sub(middle).multiply(v(1, 0.6, 1)).normalize().lerp(UP, 0.35).normalize()
      const c = shade(mix('#7aa844', '#a9c760', r()), tone + 0.03 * n.y)
      const wide = p.clone().addScaledVector(down, l * 0.4)
      const [left, right, tip] = [wide.clone().addScaledVector(side, l * 0.36), wide.clone().addScaledVector(side, -l * 0.36), p.clone().addScaledVector(down, l)]
      m.triangle(p, left, tip, n, c)
      m.triangle(p, tip, right, n, shade(c, -0.03))
    }
  }
  return m.build()
}

/** English lavender: a grey-green cushion of narrow leaves under a fan of purple spikes. About 60 cm tall. */
export function lavender(detail: Detail = 0): BufferGeometry {
  const m = new ModelBuilder()
  const r = rng(5)
  // A dark, twiggy cushion that the leaves grow from, so no ground shows through the middle.
  const cushion = (f: number) => 0.15 * Math.sqrt(1 - f * f)
  m.surface(
    (detail === 0 ? [0, 0.35, 0.65, 0.87, 1] : [0, 0.7, 1]).map((f) => Array.from({ length: [13, 9, 6][detail] }, (_, k, sides = [12, 8, 5][detail]) => heading((k / sides) * Math.PI * 2).multiplyScalar(0.17 * f).add(v(0, cushion(f), 0)))),
    (row) => mix(detail === 2 ? '#8b9d7f' : '#6c7f60', '#4c5a43', row / [4, 2, 2.5][detail]),
    UP,
    0.4
  )
  const LEAVES = [520, 150, 26][detail]
  const wide = [1, 1.9, 4.6][detail]
  for (let i = 0; i < LEAVES; i++) {
    const f = Math.sqrt((i + 0.5) / LEAVES)
    const out = heading(i * 2.39996)
    const base = out.clone().multiplyScalar(0.165 * f).add(v(0, cushion(f) - 0.02, 0))
    const len = r(0.1, 0.16)
    const dir = out.clone().multiplyScalar(0.95 * f * f).add(v(r(-0.3, 0.3), 1.05 - 0.45 * f, r(-0.3, 0.3))).normalize()
    const side = dir.clone().cross(heading(r(0, 6.3))).normalize().multiplyScalar(0.0062 * wide)
    const c = mix('#8ea382', '#b6c3a6', r())
    const [low, tip] = [base.clone().addScaledVector(dir, len * 0.35), base.clone().addScaledVector(dir, len)]
    const n = out.clone().multiplyScalar(f).add(UP).normalize()
    m.triangle(base, low.clone().add(side), tip, n, shade(c, -0.07), shade(c, 0.05))
    m.triangle(base, tip, low.clone().sub(side), n, shade(c, -0.1), shade(c, 0.02))
  }
  const STEMS = [95, 48, 22][detail]
  for (let i = 0; i < STEMS; i++) {
    const f = Math.sqrt((i + 0.5) / STEMS)
    const out = heading(i * 2.39996 + 0.5)
    const len = r(0.4, 0.5) * (1 - 0.12 * f)
    const dir = out.clone().multiplyScalar(0.85 * f).add(v(r(-0.09, 0.09), 1, r(-0.09, 0.09))).normalize()
    const start = out.clone().multiplyScalar(0.1 * f).add(v(0, 0.1, 0))
    const at = (d: number) => start.clone().addScaledVector(dir, d).add(v(0, -0.09 * f * (d / len) ** 2 * len, 0))
    const lean = heading(i * 2.39996 + 2)
    if (detail > 0) {
      // A flat stem, and a flower of a few sides.
      const w = [0, 0.0035, 0.007][detail]
      const c = mix('#7f9468', '#93a47c', r())
      m.triangle(at(0), at(len).addScaledVector(lean, w), at(len).addScaledVector(lean, -w), out.clone().lerp(UP, 0.6).normalize(), c)
      const p = mix('#7d62c6', '#a48fe0', r())
      const fat = [0, 0.0145, 0.023][detail]
      m.tube([at(len), at(len + 0.03), at(len + 0.072)], [0.004, fat, 0.001], 3, (ring, k) => shade(p, 0.03 * ring + (k === 0 ? 0.04 : -0.03)))
      continue
    }
    m.tube([at(0), at(len * 0.5), at(len)], [0.0028, 0.0024, 0.002], 3, () => mix('#7f9468', '#93a47c', r()))
    // The flower: whorls of buds, wide in the middle and pointed at the top, with one whorl lower down the stem.
    const petal = mix('#7d62c6', '#a48fe0', r())
    const buds = (from: number, sizes: number[]) => m.tube(sizes.map((_, k) => at(from + 0.0085 * k)), sizes, 5, (ring, k) => shade(petal, ((ring + k) % 2 === 0 ? 0.05 : -0.06) + 0.008 * ring))
    buds(len - 0.045, [0.002, 0.0085, 0.002])
    buds(len, [0.003, 0.0105, 0.0085, 0.0125, 0.0095, 0.012, 0.008, 0.009, 0.001])
  }
  return m.build()
}

/** Hosta: a low mound of broad, ribbed, cream-edged leaves, with a few lilac flower stems. About 45 cm tall, 90 cm across. */
export function hosta(detail: Detail = 0): BufferGeometry {
  const m = new ModelBuilder()
  const r = rng(23)
  const COUNT = [34, 34, 15][detail]
  for (let i = 0; i < COUNT; i++) {
    const f = i / (COUNT - 1)
    const out = heading(i * 2.39996)
    const side = v(-out.z, 0, out.x)
    const stalk = 0.1 + 0.16 * f
    const rise = 0.34 - 0.2 * f + r(-0.02, 0.02)
    const neck = out.clone().multiplyScalar(stalk).add(v(0, rise, 0))
    if (detail < 2) m.tube([v(0, 0, 0), neck.clone().multiply(v(0.45, 0.65, 0.45)), neck], [0.008, 0.007, 0.005], detail === 0 ? 5 : 3, () => mix('#8fae62', '#6d9150', f))

    const len = r(0.2, 0.25) * (0.8 + 0.25 * f)
    const half = len * [0.39, 0.39, 0.6][detail]
    const twist = r(-0.18, 0.18)
    const tone = r(-0.025, 0.035)
    const LONG = [10, 5, 2][detail]
    // Across the leaf, -1 to 1. The lighter leaf keeps a narrow strip for its cream edge.
    const ACROSS = detail === 0 ? Array.from({ length: 13 }, (_, b) => b / 6 - 1) : detail === 1 ? [-1, -0.84, 0, 0.84, 1] : [-1, 0, 1]
    const rows = Array.from({ length: LONG + 1 }, (_, a) => {
      const t = a / LONG
      // Heart shaped: broad near the stalk, drawn out to a point.
      const w = half * Math.min(1, Math.sin(Math.PI * Math.min(1, 0.13 + t * 0.87) ** 0.72) * 1.04)
      const centre = neck.clone().addScaledVector(out, len * t * (1 - 0.12 * t)).add(v(0, len * (0.3 * t - 0.85 * t * t), 0))
      return ACROSS.map((u, b) => {
        const rib = detail > 0 || b % 2 === 0 ? 0 : 0.0028 * Math.sin(Math.PI * t)
        const cup = 0.2 * Math.abs(u) - 0.12 * u * u
        return centre.clone().addScaledVector(side, u * w).addScaledVector(out, -0.06 * len * Math.abs(u) * (1 - t) ** 3).add(v(0, w * cup + rib + u * w * twist, 0))
      })
    })
    const green = mix('#2f6b45', '#4f8a4c', r())
    m.surface(rows, (a, b) => {
      const middle = (ACROSS.length - 1) / 2
      if (detail === 2) return shade(mix(green, '#dfe2ac', b === middle ? 0 : 0.35), tone)
      const rim = b === 0 || b === ACROSS.length - 1 || a === LONG
      if (rim) return mix('#e6e6b4', '#d3dc9a', 0.4)
      return shade(green, tone + (detail > 0 ? 0 : b % 2 === 0 ? -0.025 : 0.02) + (b === middle ? 0.06 : 0))
    }, UP, 0.25)
  }
  for (let i = 0; i < 3; i++) {
    const out = heading(i * 2.2 + 0.8)
    const at = (t: number) => out.clone().multiplyScalar(0.03 + 0.12 * t * t).add(v(0, 0.62 * t, 0))
    m.tube([at(0), at(0.35), at(0.7), at(1)], [0.005, 0.0045, 0.0035, 0.002].map((w) => w * [1, 1.2, 2][detail]), detail === 0 ? 5 : 3, () => mix('#8fa566', '#8fa566', 0))
    for (let k = 0; k < 11; k += [1, 1, 3][detail]) {
      const from = at(0.66 + 0.034 * k)
      const d = heading(k * 2.4).add(v(0, -0.75 + 0.06 * k, 0)).normalize()
      const size = 0.045 * (1 - k * 0.055)
      m.tube([from, from.clone().addScaledVector(d, size * 0.6), from.clone().addScaledVector(d, size)], [0.002, size * 0.17, size * 0.34].map((w) => w * [1, 1, 2][detail]), detail === 0 ? 6 : 3, (ring) => mix('#a78bc9', '#dccdec', ring / 2))
    }
  }
  return m.build()
}

/** One fern frond from `top` metres up, reaching out at `angle`. */
export function frond(m: ModelBuilder, r: (min?: number, max?: number) => number, detail: Detail, top: number, angle: number, len: number, lift: number, droop: number, tone: Color): void {
  const out = heading(angle)
  const side = v(-out.z, 0, out.x)
  const at = (t: number) => out.clone().multiplyScalar(0.05 + len * (t - 0.16 * t * t)).add(v(0, top + len * (lift * t - droop * t * t), 0))
  if (detail === 2) {
    // The whole frond as one tapering, arching leaf.
    const shape = [0.05, 0.35, 0.7, 1]
    m.surface(shape.map((t, i) => [-1, 0, 1].map((s) => at(t).addScaledVector(side, s * len * [0.07, 0.17, 0.13, 0.01][i]).add(v(0, s === 0 ? 0.04 : 0, 0)))), (_, j) => shade(tone, j === 1 ? 0.02 : -0.02), UP, 0.4)
    return
  }
  const SPINE = [9, 4, 1][detail]
  const spine = Array.from({ length: SPINE + 1 }, (_, i) => at(i / SPINE))
  m.tube(spine, spine.map((_, i) => 0.014 * (1 - i / SPINE) + 0.002), detail === 0 ? 5 : 3, (i) => mix('#6b4a2c', '#8aa04e', (i / SPINE) * 2.2))
  const PAIRS = [30, 20, 1][detail]
  for (let k = 0; k < PAIRS; k++) {
    const t = 0.09 + 0.9 * (k / (PAIRS - 1))
    const p = at(t)
    const along = at(Math.min(1, t + 0.02)).sub(at(t - 0.02)).normalize()
    const reach = 0.36 * (len / 1.7) * Math.min(1, 0.4 + 3.2 * (t - 0.09)) * (1 - t ** 2.6) + 0.015
    for (const s of [-1, 1]) {
      const dir = side.clone().multiplyScalar(s).addScaledVector(along, 0.35).add(v(0, -0.12, 0)).normalize()
      const n = dir.clone().cross(along).normalize()
      if (n.y < 0) n.negate()
      n.lerp(UP, 0.4).normalize()
      const c = shade(tone, r(-0.02, 0.02) + 0.05 * t)
      // The leaflet: saw-toothed on both sides, tapering, and hanging a little.
      const TEETH = 4
      const point = (u: number) => p.clone().addScaledVector(dir, reach * u).add(v(0, -0.22 * reach * u * u, 0))
      if (detail === 1) {
        const w = 0.036 * (len / 1.7) * (0.6 + 0.4 * (1 - t))
        m.triangle(p.clone().addScaledVector(along, w), p.clone().addScaledVector(along, -w), point(1), n, shade(c, -0.02), shade(c, 0.05))
        continue
      }
      for (let q = 0; q < TEETH; q++) {
        const [a, b] = [point(q / TEETH), point((q + 1) / TEETH)]
        const w = 0.031 * (len / 1.7) * (1 - (q / TEETH) ** 1.5) * (0.6 + 0.4 * (1 - t))
        // Each tooth widens from the midrib and points at the leaflet's tip; the next one starts under it.
        const deep = a.clone().lerp(b, 0.55)
        for (const e of [-1, 1]) {
          const edge = deep.clone().addScaledVector(along, e * w)
          m.triangle(a, b, edge, n, shade(c, -0.03), shade(c, 0.04))
          m.triangle(edge, b, b.clone().addScaledVector(along, e * w * 0.72).addScaledVector(dir, reach * 0.05), n, shade(c, 0.01), shade(c, 0.06))
        }
      }
    }
  }
}

/** Soft tree fern (Dicksonia antarctica): a fibrous brown trunk with a crown of long, arching fronds. About 2.6 m tall. */
export function treeFern(detail: Detail = 0): BufferGeometry {
  const m = new ModelBuilder()
  const r = rng(42)
  const TOP = 1.7
  const RINGS = [26, 9, 2][detail]
  const rough = Array.from({ length: RINGS + 1 }, () => Array.from({ length: 12 }, () => r()))
  const trunk = Array.from({ length: RINGS + 1 }, (_, i) => v(0.03 * Math.sin((i / RINGS) * 3.2), (TOP * i) / RINGS, 0.02 * Math.cos((i / RINGS) * 3.7)))
  m.tube(trunk, trunk.map((_, i) => 0.13 + 0.035 * Math.exp((-i / RINGS) * 9) + 0.03 * (i / RINGS) + (detail === 2 ? 0.02 : 0.012 * (i % 2))), [12, 8, 5][detail], (i, k) => mix('#50382a', '#94704f', rough[i][k]))
  // Old frond bases and matted roots stand off the trunk.
  const TUFTS = [300, 90, 0][detail]
  for (let i = 0; i < TUFTS; i++) {
    const h = TOP * (i / TUFTS)
    const out = heading(i * 2.39996)
    const p = out.clone().multiplyScalar(0.135 + 0.03 * (h / TOP)).add(v(0, h, 0))
    const side = v(-out.z, 0, out.x).multiplyScalar(r(0.012, 0.022) * [1, 1.7, 1][detail])
    const tip = p.clone().addScaledVector(out, r(0.02, 0.05)).add(v(0, r(0.05, 0.11), 0))
    m.triangle(p.clone().add(side), p.clone().sub(side), tip, out, mix('#5a3e2a', '#80593a', r()), mix('#a37a50', '#b98f62', r()))
  }

  const grow = (angle: number, len: number, lift: number, droop: number, tone: Color) => frond(m, r, detail, TOP, angle, len, lift, droop, tone)
  const [OUTER, INNER] = detail === 2 ? [10, 7] : [15, 11]
  for (let i = 0; i < OUTER; i++) grow((i / OUTER) * Math.PI * 2 + r(-0.1, 0.1), r(1.5, 1.75), 0.42, 0.78, mix('#3f7d34', '#54913d', r()))
  for (let i = 0; i < INNER; i++) grow((i / INNER) * Math.PI * 2 + 0.3 + r(-0.1, 0.1), r(1.25, 1.5), 0.85, 0.85, mix('#4a8a35', '#649f41', r()))
  // New fronds, still curled up.
  for (let i = 0; i < [5, 0, 0][detail]; i++) {
    const out = heading(i * 1.26 + 0.6)
    const curl = Array.from({ length: 15 }, (_, k) => {
      const t = k / 14
      if (t < 0.5) return out.clone().multiplyScalar(0.04 + 0.05 * t).add(v(0, TOP + 0.55 * t, 0))
      const a = (t - 0.5) * 2
      const turn = a * 7
      const size = 0.05 * (1 - 0.75 * a)
      return out.clone().multiplyScalar(0.065 + 0.05 - size * Math.cos(turn)).add(v(0, TOP + 0.275 + size * Math.sin(turn), 0))
    })
    m.tube(curl, curl.map((_, k) => 0.014 - 0.0006 * k), 6, (k) => mix('#6e5230', '#8aa548', k / 12))
  }
  return m.build()
}
