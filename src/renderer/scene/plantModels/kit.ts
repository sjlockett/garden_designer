import { IcosahedronGeometry, type BufferGeometry, type Color, type Vector3 } from 'three'
import { heading, mix, ModelBuilder, rng, shade, v, type Detail } from './builder'

export const UP = v(0, 1, 0)
/** Turns each step by the golden angle, which spreads any number of things evenly round a circle. */
export const GOLDEN = 2.39996

/** Two colours to vary between. */
export type Pair = readonly [string, string]
/** An egg-shaped part of a crown: its middle, and its radius sideways and upwards. */
export type Lump = { at: Vector3; wide: number; tall: number }
export type LeafKind = 'plain' | 'maple' | 'three'
export type Leaves = {
  /** Leaves in the full model; the lighter ones have fewer, larger leaves. */
  count: number
  length: number
  /** Width as a fraction of length. */
  width: number
  colours: Pair
  kind?: LeafKind
  /** How far leaves hang (1) rather than follow the crown (0); below 0 they stand up. */
  droop?: number
  /** The colour behind the leaves that fills the crown in; null leaves it open. */
  core?: string | null
}
export type Spot = { p: Vector3; n: Vector3 }

const cores = [1, 1, 0].map((level) => new IcosahedronGeometry(1, level))

/** The parts that plants are put together from. Every part draws itself more simply at the lighter levels of detail. */
export class Kit extends ModelBuilder {
  readonly r: (min?: number, max?: number) => number
  constructor(seed: number, readonly d: Detail) {
    super()
    this.r = rng(seed)
  }

  /** The value for this level of detail. */
  pick<T>(full: T, middle: T, far: T): T {
    return [full, middle, far][this.d]
  }

  /** A few of `count` things, for flowers and stems: all of them, a half, and at most `most`. */
  some(count: number, most = 16): number {
    return this.pick(count, Math.ceil(count * 0.6), Math.min(most, Math.ceil(count * 0.6)))
  }

  jitter(by: number): Vector3 {
    return v(this.r(-by, by), this.r(-by, by), this.r(-by, by))
  }

  leaf(at: Vector3, dir: Vector3, n: Vector3, length: number, width: number, colour: Color, kind: LeafKind = 'plain'): void {
    const side = dir.clone().cross(n).normalize()
    const blade = (d: Vector3, s: Vector3, l: number, w: number): void => {
      const mid = at.clone().addScaledVector(d, l * 0.45)
      const tip = at.clone().addScaledVector(d, l)
      this.triangle(at, mid.clone().addScaledVector(s, w / 2), tip, n, colour)
      this.triangle(at, tip, mid.addScaledVector(s, -w / 2), n, shade(colour, -0.03))
    }
    if (kind === 'plain' || this.d === 2) return blade(dir, side, length, length * width)
    const turns = kind === 'three' ? [-0.75, 0, 0.75] : this.pick([-1.35, -0.65, 0, 0.65, 1.35], [-0.9, 0, 0.9], [0])
    for (const a of turns) {
      const d = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a))
      blade(d, d.clone().cross(n).normalize(), length * (1 - 0.18 * Math.abs(a)), length * width)
    }
  }

  /** Spots spread over the outside of a crown, none of them inside another lump. */
  spots(lumps: Lump[], count: number, lowest = -1): Spot[] {
    const area = lumps.map((l) => l.wide * (l.wide + 2 * l.tall))
    const all = area.reduce((a, b) => a + b, 0)
    const out: Spot[] = []
    for (let tries = 0; out.length < count && tries < count * 14; tries++) {
      let pick = this.r(0, all)
      const i = Math.max(0, area.findIndex((a) => (pick -= a) <= 0))
      const { at, wide, tall } = lumps[i]
      const y = this.r(lowest, 1)
      const u = heading(this.r(0, Math.PI * 2)).multiplyScalar(Math.sqrt(1 - y * y)).add(v(0, y, 0))
      // A flat lump has more top than side: thin the crowding round its rim.
      if (this.r() > Math.hypot(u.x / wide, u.y / tall, u.z / wide) * Math.min(wide, tall)) continue
      const p = at.clone().add(v(u.x * wide, u.y * tall, u.z * wide))
      const hidden = lumps.some((o, j) => j !== i && Math.hypot((p.x - o.at.x) / o.wide, (p.y - o.at.y) / o.tall, (p.z - o.at.z) / o.wide) < 0.86)
      if (!hidden && p.y > 0) out.push({ p, n: v(u.x / wide, u.y / tall, u.z / wide).normalize() })
    }
    return out
  }

  crown(lumps: Lump[], { count, length, width, colours, kind, droop = 0.3, core = null }: Leaves): void {
    const low = Math.min(...lumps.map((l) => l.at.y - l.tall))
    const high = Math.max(...lumps.map((l) => l.at.y + l.tall))
    // The leaves stand on the filling, so it stops short of the outline by most of a leaf.
    const inside = (size: number): number => Math.max(size * 0.45, Math.min(size, size * 1.12 - length * this.pick(0.55, 0.7, 1)))
    if (core !== null) for (const l of lumps) this.core({ at: l.at, wide: inside(l.wide), tall: inside(l.tall) }, core)
    const share = this.pick(1, 0.26, Math.min(0.09, 170 / count))
    const n = Math.round(count * share)
    const long = length * Math.sqrt(1 / share) * this.pick(1, 0.92, 0.95)
    for (const s of this.spots(lumps, n)) {
      const depth = this.r(0, 1)
      const dir = s.n.clone().multiplyScalar(0.45).add(this.jitter(0.9)).add(v(0, -1.6 * droop, 0)).normalize()
      const face = s.n.clone().add(this.jitter(0.35)).normalize()
      // Leaves grow from inside the outline, so the crown keeps its size.
      const at = s.p.clone().addScaledVector(s.n, -long * this.pick(0.2 + 0.5 * depth, 0.15 + 0.45 * depth, 0.1 + 0.35 * depth))
      const light = 0.05 * ((s.p.y - low) / (high - low)) - 0.05 * depth
      this.leaf(at, dir, face.lerp(s.n, 0.5).lerp(UP, 0.3).normalize(), long * this.r(0.8, 1.15), width, shade(mix(colours[0], colours[1], this.r()), light), kind)
    }
  }

  /** A solid, dark, slightly lumpy middle. */
  core({ at, wide, tall }: Lump, colour: string): void {
    const g = cores[this.d]
    const pos = g.getAttribute('position')
    const size = 0.92
    const point = (i: number) => {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const bump = 1 + 0.06 * Math.sin(9 * x + 7 * y + 5 * z)
      return { u: v(x, y, z), p: at.clone().add(v(x * wide, y * tall, z * wide).multiplyScalar(size * bump)) }
    }
    for (let i = 0; i < pos.count; i++) {
      const { u, p } = point(i)
      p.y = Math.max(p.y, 0)
      this.vertex(p, u, shade(colour, 0.05 * u.y))
    }
  }

  /** A wooden or green stem through `path`, tapering from `from` to `to`. */
  stem(path: Vector3[], from: number, to: number, colour: string | Color, sides = this.pick(7, 4, 3)): void {
    const c = mix(colour, colour, 0)
    this.tube(path, path.map((_, i) => from + ((to - from) * i) / (path.length - 1)), sides, (ring, k) => shade(c, 0.035 * Math.sin(k * 2.7 + ring * 1.3)))
  }

  /** A trunk that forks into a limb for each lump of the crown. */
  trunk(height: number, thick: number, lumps: Lump[], colour: string, lean = 0): void {
    const at = (t: number) => v(lean * Math.sin(t * 2.6), height * t, lean * 0.6 * Math.sin(t * 3.4))
    const steps = this.pick(6, 3, 1)
    this.stem([v(0, 0, 0), ...Array.from({ length: steps }, (_, i) => at((i + 1) / steps))], thick, thick * 0.62, colour)
    const limbs = this.d === 2 ? [] : lumps
    limbs.forEach((l, i) => {
      const from = at(0.7 + 0.3 * ((i * 0.37) % 1))
      const to = l.at
      const mid = from.clone().lerp(to, 0.5).add(v(0, -0.12 * Math.abs(to.y - from.y), 0))
      this.stem([from, mid, to], thick * 0.48, thick * 0.1, colour, this.pick(5, 3, 3))
    })
  }

  /** A flat or cupped petal; `open` is 0 for closed round the middle and 1 for flat. */
  private petal(at: Vector3, axis: Vector3, out: Vector3, length: number, width: number, open: number, colour: Color, tip: Color, pointed: boolean): void {
    const side = axis.clone().cross(out).normalize()
    const where = (t: number) => at.clone().addScaledVector(out, length * (open * t + (1 - open) * 0.42 * Math.sin(Math.PI * 0.75 * t))).addScaledVector(axis, length * (1 - open) * t)
    const n = axis.clone().lerp(out, 0.25 + 0.35 * (1 - open)).normalize()
    const [mid, end] = [where(0.55), where(1)]
    const [l, m] = [mid.clone().addScaledVector(side, width / 2), mid.clone().addScaledVector(side, -width / 2)]
    if (pointed || this.d > 0) {
      this.triangle(at, l, m, n, colour)
      this.triangle(l, m, end, n, tip)
      return
    }
    const [a, b] = [end.clone().addScaledVector(side, width * 0.3), end.clone().addScaledVector(side, -width * 0.3)]
    this.triangle(at, l, m, n, colour, shade(tip, -0.02))
    this.triangle(l, a, b, n, tip)
    this.triangle(l, b, m, n, tip)
  }

  /** A flower of petals round an axis: `rings` from the outside in, each ring smaller and more closed. */
  bloom(at: Vector3, axis: Vector3, size: number, o: { petals: number; rings?: number; open?: number; wide?: number; colours: Pair; eye?: string; eyeSize?: number; pointed?: boolean }): void {
    const { petals, rings = 1, open = 0.85, wide = 0.75, colours, eye, eyeSize = 0.18, pointed = false } = o
    if (this.d === 2) return this.card(at, axis, size * 1.15, mix(colours[0], colours[1], 0.6))
    const a = (Math.abs(axis.y) > 0.9 ? v(1, 0, 0) : UP).clone().cross(axis).normalize()
    const b = axis.clone().cross(a)
    const turned = this.r(0, 6)
    const drawn = this.pick(rings, Math.min(rings, 2), 1)
    const count = this.pick(petals, Math.min(petals, 8), 4)
    for (let ring = 0; ring < drawn; ring++) {
      const f = ring / Math.max(1, drawn)
      for (let i = 0; i < count; i++) {
        const t = turned + ((i + ring * 0.5) / count) * Math.PI * 2
        const out = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t))
        const length = (size / 2) * (1 - 0.55 * f)
        const w = ((2 * Math.PI * length) / petals) * wide * (count < petals ? petals / count : 1)
        this.petal(at.clone().addScaledVector(axis, size * 0.05 * ring), axis, out, length, w, open * (1 - 0.75 * f), mix(colours[0], colours[1], 0.2 + f), shade(mix(colours[1], colours[0], f * 0.7), this.r(-0.02, 0.02)), pointed)
      }
    }
    if (eye !== undefined) this.spindle(at.clone().addScaledVector(axis, -0.02 * size), axis, size * eyeSize * 0.7, (size * eyeSize) / 1.5, mix(eye, eye, 0), this.pick(7, 4, 3), 0.4, 0.6)
  }

  /** A flat diamond facing `n`: a whole flower or cluster seen from far away. */
  card(at: Vector3, n: Vector3, size: number, colour: Color, along?: Vector3, long = 1): void {
    const a = (along ?? (Math.abs(n.y) > 0.9 ? v(1, 0, 0) : UP).clone().cross(n)).clone().normalize()
    const b = a.clone().cross(n).normalize()
    if (b.lengthSq() < 0.1) b.copy(heading(1.1))
    const [h, w] = [(size * long) / 2, size / 2]
    const p = at.clone().addScaledVector(n, size * 0.12)
    const [t, u, l, m] = [p.clone().addScaledVector(a, h), p.clone().addScaledVector(a, -h), p.clone().addScaledVector(b, w), p.clone().addScaledVector(b, -w)]
    this.triangle(t, l, u, n, colour)
    this.triangle(t, u, m, n, shade(colour, 0.03))
  }

  /** A pointed, round-bellied solid: a bud, a berry, a flower's eye or a distant flower spike. */
  spindle(at: Vector3, dir: Vector3, length: number, radius: number, colour: Color, sides = this.pick(5, 4, 3), belly = 0.45, end = 0.12): void {
    const p = (t: number) => at.clone().addScaledVector(dir, length * t)
    this.tube([p(0), p(belly), p(1)], [radius * 0.35, radius, radius * end], sides, (ring, k) => shade(colour, 0.03 * (ring - 1) + (k % 2 === 0 ? 0.025 : -0.025)))
  }

  ball(at: Vector3, radius: number, colour: Color, sides = this.pick(7, 4, 3)): void {
    const p = (y: number) => at.clone().add(v(0, y * radius, 0))
    const [rings, wide] = this.d === 0 && sides > 5 ? [[-1, -0.6, 0.1, 0.7, 1], [0.05, 0.8, 1, 0.7, 0.05]] : [[-1, 0, 1], [0.05, 1, 0.05]]
    this.tube(rings.map(p), wide.map((w) => w * radius), sides, (ring) => shade(colour, 0.04 * (ring / rings.length - 0.5)))
  }

  /**
   * A head of many tiny flowers along `dir`: a dome (hydrangea), a cone (lilac) or a spike (buddleja), by its length
   * against its radius and by `taper` (0 round, 1 pointed at the far end).
   */
  head(at: Vector3, dir: Vector3, length: number, radius: number, colours: Pair, o: { florets?: number; taper?: number; bit?: number } = {}): void {
    const { florets = 60, taper = 0, bit = radius * 0.34 } = o
    const middle = mix(colours[0], colours[1], 0.4)
    const girth = (t: number) => radius * (taper * (t < 0.15 ? 0.5 + t / 0.3 : 1.08 * (1 - t) ** 0.8 + 0.06) + (1 - taper) * Math.sqrt(Math.max(0.02, 1 - (2 * t - 1) ** 2)))
    if (this.d === 2) {
      // Larger and further out, or the large leaves of the lightest model would bury it.
      return this.spindle(at.clone().addScaledVector(dir, Math.min(length, radius) * 0.6), dir, length * 1.1, radius * 1.3, middle, 3, taper > 0.5 ? 0.25 : 0.5)
    }
    const ts = this.pick([0, 0.2, 0.5, 0.8, 1], [0, 0.3, 0.75, 1], [0, 1])
    const inner = this.pick(0.86, 1, 1)
    this.tube(ts.map((t) => at.clone().addScaledVector(dir, length * t)), ts.map((t) => girth(t) * inner), this.pick(6, 5, 3), (ring, k) => shade(middle, ((ring + k) % 2 === 0 ? 0.015 : -0.025) - this.pick(0.04, 0, 0)))
    if (this.d > 0) return
    const a = (Math.abs(dir.y) > 0.9 ? v(1, 0, 0) : UP).clone().cross(dir).normalize()
    const b = dir.clone().cross(a)
    for (let i = 0; i < florets; i++) {
      const t = 0.02 + 0.97 * ((i + 0.5) / florets)
      const out = a.clone().multiplyScalar(Math.cos(i * GOLDEN)).addScaledVector(b, Math.sin(i * GOLDEN))
      const n = out.clone().addScaledVector(dir, taper > 0.5 ? 0.3 : 2 * t - 1).normalize()
      const p = at.clone().addScaledVector(dir, length * t).addScaledVector(out, girth(t))
      this.card(p, n, bit * this.r(0.8, 1.2), shade(mix(colours[0], colours[1], this.r()), this.r(-0.02, 0.03)), heading(this.r(0, 6)).cross(n))
    }
  }

  /** A hanging or nodding bell or trumpet, open at the far end. */
  bell(at: Vector3, dir: Vector3, length: number, radius: number, colour: Color, lip: Color = shade(colour, 0.08)): void {
    if (this.d === 2) return this.card(at.clone().addScaledVector(dir, length / 2), dir.clone().add(UP).normalize(), length, colour)
    const ts = this.pick([0, 0.25, 0.75, 1], [0, 1], [0, 1])
    const rs = this.pick([0.25, 0.6, 0.7, 1.05], [0.3, 1], [0.3, 1])
    this.tube(ts.map((t) => at.clone().addScaledVector(dir, length * t)), rs.map((x) => x * radius), this.pick(6, 3, 3), (ring) => (ring === ts.length - 1 ? lip : colour))
  }

  /** A long leaf from the ground: up and out, then over. `profile` 0 is widest at the foot, 1 in the middle. */
  strap(base: Vector3, out: Vector3, o: { length: number; width: number; rise: number; droop: number; profile?: number; colours: Pair }): void {
    const { length, width, rise, droop, profile = 0, colours } = o
    const side = v(-out.z, 0, out.x)
    const steps = this.pick(7, 3, 2)
    const spread = Math.sqrt(Math.max(0.05, 1 - Math.min(0.97, rise * rise)))
    const c = mix(colours[0], colours[1], this.r())
    const rows = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps
      const p = base.clone().addScaledVector(out, length * (spread * t + 0.25 * droop * t * t)).add(v(0, length * (rise * t - droop * t * t), 0))
      const w = (width / 2) * (profile > 0 ? Math.max(0.12, Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t) ** 0.85)) * (t === 1 ? 0.2 : 1) : (1 - t ** 3) * 0.95 + 0.05)
      return this.d === 0 ? [-1, 0, 1].map((s) => p.clone().addScaledVector(side, s * w).add(v(0, Math.abs(s) * w * 0.35, 0))) : [-1, 1].map((s) => p.clone().addScaledVector(side, s * w))
    })
    this.surface(rows, (i, j) => shade(c, -0.05 + (0.1 * i) / steps + (j === 1 && this.d === 0 ? 0.03 : 0)), UP, 0.35)
  }

  /** A clump of strap leaves from a small foot. */
  straps(count: number, foot: number, o: { length: number; width: number; rise: Pair2; droop: Pair2; profile?: number; colours: Pair }): void {
    const n = this.pick(count, Math.ceil(count * 0.6), Math.min(26, Math.ceil(count * 0.3)))
    const wide = o.width * Math.min(4, (count / n) ** 0.8)
    for (let i = 0; i < n; i++) {
      const f = Math.sqrt((i + 0.5) / n)
      const out = heading(i * GOLDEN)
      this.strap(out.clone().multiplyScalar(foot * f), out, { ...o, length: o.length * this.r(0.8, 1.05), width: wide, rise: o.rise[1] + (o.rise[0] - o.rise[1]) * f, droop: o.droop[0] + (o.droop[1] - o.droop[0]) * f })
    }
  }

  /**
   * A round leaf on a stalk, held facing up: `points` round its edge, cut in to `cut` of its radius between them
   * (0.95 round, 0.8 lobed, 0.2 fingers).
   */
  round(at: Vector3, n: Vector3, radius: number, points: number, cut: number, colour: Color): void {
    if (this.d === 2) return this.card(at, n, radius * 2, colour)
    const a = (Math.abs(n.x) > 0.9 ? v(0, 0, 1) : v(1, 0, 0)).clone().cross(n).normalize()
    const b = n.clone().cross(a)
    const turn = this.r(0, 6)
    const rim = Array.from({ length: points * 2 }, (_, i) => {
      const t = turn + (i / (points * 2)) * Math.PI * 2
      const far = radius * (i % 2 === 0 ? 1 : cut)
      return at.clone().addScaledVector(a, Math.cos(t) * far).addScaledVector(b, Math.sin(t) * far).addScaledVector(n, -0.18 * far)
    })
    rim.forEach((p, i) => this.triangle(at, p, rim[(i + 1) % rim.length], n, i % 2 === 0 ? colour : shade(colour, -0.025), shade(colour, 0.03)))
  }

  /** A low dome of round leaves on stalks. */
  mound(count: number, radius: number, height: number, leaf: { size: number; points: number; cut: number; colours: Pair; core?: string }): void {
    if (leaf.core !== undefined) this.core({ at: v(0, height * 0.2, 0), wide: radius * 0.68, tall: height * 0.68 }, leaf.core)
    const n = this.pick(count, Math.ceil(count * 0.65), Math.min(70, Math.ceil(count * 0.45)))
    const size = leaf.size * Math.sqrt(count / n)
    for (let i = 0; i < n; i++) {
      const f = Math.sqrt((i + 0.5) / n)
      const out = heading(i * GOLDEN)
      const p = out.clone().multiplyScalar((radius - size * 0.3) * f).add(v(0, height * Math.sqrt(1 - 0.97 * f * f) * this.r(0.82, 1), 0))
      const face = out.clone().multiplyScalar(1.1 * f).add(UP).add(this.jitter(0.22)).normalize()
      if (this.d === 0 && f > 0.6) this.stem([out.clone().multiplyScalar(radius * f * 0.3), p.clone().multiply(v(0.8, 0.7, 0.8)), p], 0.004, 0.003, leaf.colours[0], 3)
      this.round(p, face, size * this.r(0.8, 1.15), leaf.points, leaf.cut, shade(mix(leaf.colours[0], leaf.colours[1], this.r()), 0.05 * (1 - f) - 0.02))
    }
  }

  /** Flower stems fanning up from the foot; `top` draws what each one carries, given its end and direction. */
  stalks(count: number, o: { height: number; foot: number; lean: number; thick: number; colour: string; most?: number; vary?: number }, top: (end: Vector3, dir: Vector3, at: (t: number) => Vector3, i: number) => void): void {
    const n = this.some(count, o.most ?? 14)
    for (let i = 0; i < n; i++) {
      const f = Math.sqrt((i + 0.5) / n)
      const out = heading(i * GOLDEN + 0.9)
      const h = o.height * this.r(1 - (o.vary ?? 0.18), 1)
      const reach = o.lean * f
      const at = (t: number) => out.clone().multiplyScalar(o.foot * f + reach * (0.6 * t + 0.4 * t * t)).add(v(0, h * t, 0))
      if (this.d === 2) {
        const w = v(-out.z, 0, out.x).multiplyScalar(o.thick * 1.6)
        this.triangle(at(0).add(w), at(0).sub(w), at(1), out.clone().lerp(UP, 0.5).normalize(), mix(o.colour, o.colour, 0))
      } else this.stem(this.pick([0, 0.33, 0.66, 1], [0, 0.5, 1], [0, 1]).map(at), o.thick, o.thick * 0.6, o.colour, this.pick(5, 3, 3))
      top(at(1), at(1).sub(at(0.93)).normalize(), at, i)
    }
  }

  /** The finished model, scaled to stand exactly `height` tall and `spread` across. */
  finish(height: number, spread: number): BufferGeometry {
    const g = this.build()
    const { min, max } = g.boundingBox!
    const across = spread / Math.max(max.x - min.x, max.z - min.z)
    g.scale(across, height / max.y, across)
    // Low leaves lie on the ground rather than go through it.
    const position = g.getAttribute('position')
    for (let i = 0; i < position.count; i++) if (position.getY(i) < 0) position.setY(i, 0)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

export type Pair2 = readonly [number, number]

/** A rounded crown: one large lump in the middle and `around` smaller ones, between `low` and `high`, `radius` across. */
export function dome(k: Kit, low: number, high: number, radius: number, around: number, bulge = 0.5): Lump[] {
  const tall = (high - low) / 2
  const mid = (high + low) / 2
  const out: Lump[] = [{ at: v(0, mid, 0), wide: radius * 0.74, tall: tall * 0.86 }]
  for (let i = 0; i < around; i++) {
    const y = around === 1 ? 0 : -0.6 + (1.4 * ((i * 0.618 + 0.2) % 1))
    const at = heading(i * GOLDEN).multiplyScalar(radius * (1 - bulge) * Math.sqrt(1 - y * y * 0.7)).add(v(0, mid + tall * 0.62 * y, 0))
    out.push({ at, wide: radius * bulge * k.r(0.88, 1), tall: tall * bulge * k.r(0.85, 1.05) })
  }
  return out
}

/** A crown that narrows upwards, in tiers: `point` 1 is a cone and 0 a column. */
export function spire(low: number, high: number, radius: number, tiers: number, point: number): Lump[] {
  const crown = { at: v(0, high - (high - low) * 0.09, 0), wide: radius * Math.max(0.12, (1 - point) * 0.6), tall: (high - low) * 0.09 }
  return [crown, ...Array.from({ length: tiers }, (_, i) => {
    const t = (i + 0.5) / tiers
    const wide = radius * (1 - point * t) * (i === 0 ? 0.94 : 1)
    const tall = ((high - low) / tiers) * 0.95
    return { at: v(0, low + (high - low) * (0.5 / tiers + t * (1 - 1 / tiers)) * 0.94, 0), wide, tall: tall * 1.15 }
  })]
}
