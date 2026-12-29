import { Quaternion, type BufferGeometry, type Vector3 } from 'three'
import { heading, mix, shade, v, type Detail } from './builder'
import { dome, GOLDEN, Kit, spire, UP, type Lump, type Pair } from './kit'

type Make = (detail: Detail) => BufferGeometry
const c = (hex: string) => mix(hex, hex, 0)
const DOWN = v(0, -1, 0)

/** A crown on a trunk. Heights are from the ground. */
const treeShape = (k: Kit, clear: number, height: number, radius: number, around: number): Lump[] => dome(k, clear, height, radius, around)

const berries = (k: Kit, lumps: Lump[], count: number, radius: number, colours: Pair, each = 4): void => {
  for (const s of k.spots(lumps, k.some(count, 34), -0.6)) {
    if (k.d === 2) k.card(s.p, s.n, radius * 2.6 * Math.sqrt(each), mix(colours[0], colours[1], 0.5))
    else for (let i = 0; i < k.pick(each, Math.min(2, each), 1); i++) k.ball(s.p.clone().add(k.jitter(each > 1 ? radius * 1.7 : 0)), radius * (each > 1 ? k.pick(1, 1.4, 1) : 1), mix(colours[0], colours[1], k.r()), each > 1 ? k.pick(5, 3, 3) : undefined)
  }
}

export const japaneseMaple: Make = (d) => {
  const k = new Kit(101, d)
  // Flat tiers of leaves on a low, forked trunk.
  const lumps: Lump[] = Array.from({ length: 9 }, (_, i) => ({
    at: heading(i * GOLDEN).multiplyScalar(i === 0 ? 0 : 0.35 + 0.45 * ((i * 0.618) % 1)).add(v(0, 2.12 - 0.155 * i, 0)),
    wide: k.r(0.55, 0.72), tall: 0.24
  }))
  k.trunk(0.75, 0.07, lumps, '#5a4a42', 0.08)
  k.crown(lumps, { count: 2900, length: 0.125, width: 0.26, colours: ['#7d1f24', '#b8402c'], kind: 'maple', droop: 0.35, core: '#4a1418' })
  return k.finish(2.4, 2.5)
}

export const apple: Make = (d) => {
  const k = new Kit(102, d)
  const lumps = treeShape(k, 1.1, 3.9, 1.7, 8)
  k.trunk(1.7, 0.11, lumps, '#6a5a4c', 0.08)
  k.crown(lumps, { count: 5200, length: 0.12, width: 0.55, colours: ['#4a7a34', '#77a04a'], core: '#2c4a22' })
  berries(k, lumps, 75, 0.05, ['#b52b26', '#d8892f'], 1)
  return k.finish(4, 3.5)
}

export const crabApple: Make = (d) => {
  const k = new Kit(103, d)
  const lumps = treeShape(k, 1.3, 4.5, 1.6, 9)
  k.trunk(1.9, 0.09, lumps, '#665548', 0.06)
  k.crown(lumps, { count: 3400, length: 0.1, width: 0.5, colours: ['#567f3a', '#86a851'], core: '#5a6a3c' })
  for (const s of k.spots(lumps, k.pick(420, 170, 90), -0.7)) k.bloom(s.p, s.n, k.pick(0.13, 0.2, 0.3), { petals: 5, colours: ['#f29db6', '#fdeef2'], eye: '#e8c65a', eyeSize: 0.16 })
  return k.finish(4.5, 3.5)
}

export const cherry: Make = (d) => {
  const k = new Kit(104, d)
  const lumps = treeShape(k, 1.5, 4.9, 2.4, 10)
  k.trunk(1.9, 0.14, lumps, '#5b4440', 0.05)
  k.crown(lumps, { count: 8200, length: 0.13, width: 0.62, colours: ['#e79db8', '#f7cbd9'], core: '#cf8aa3' })
  for (const s of k.spots(lumps, k.pick(330, 150, 110), -0.9)) k.bloom(s.p.clone().add(k.jitter(0.05)), s.n, k.pick(0.24, 0.27, 0.46), { petals: 5, rings: 2, wide: 0.9, colours: ['#f3a8c2', '#fcdde7'] })
  return k.finish(5, 5)
}

export const magnolia: Make = (d) => {
  const k = new Kit(105, d)
  const lumps = treeShape(k, 0.9, 3.9, 1.9, 9)
  k.trunk(1.2, 0.1, lumps, '#8a7f76', 0.08)
  k.crown(lumps, { count: 1500, length: 0.17, width: 0.5, colours: ['#7d9c4c', '#a6bd68'], core: null, droop: 0.1 })
  // Twigs from the limbs to the flowers: this one blooms before it is in full leaf.
  for (const s of k.spots(lumps, k.pick(150, 130, 90), -0.5)) {
    const axis = s.n.clone().lerp(UP, 0.65).normalize()
    if (d < 2) k.stem([s.p.clone().addScaledVector(s.n, -0.6).add(v(0, -0.2, 0)), s.p.clone().addScaledVector(axis, -0.12), s.p], 0.018, 0.008, '#8a7f76', 3)
    k.bloom(s.p, axis, k.pick(0.36, 0.38, 0.42), { petals: 6, rings: 2, open: 0.3, wide: 0.9, colours: ['#cc5f8f', '#f8dfe8'] })
  }
  return k.finish(4, 4)
}

export const rowan: Make = (d) => {
  const k = new Kit(106, d)
  const lumps = treeShape(k, 1.9, 6.9, 1.9, 10)
  k.trunk(2.8, 0.11, lumps, '#8b8379', 0.05)
  k.crown(lumps, { count: 5400, length: 0.2, width: 0.24, colours: ['#4f7f3a', '#7fa24c'], droop: 0.45, core: '#33512a' })
  berries(k, lumps, 100, 0.05, ['#d5381f', '#ef7a28'], 7)
  return k.finish(7, 4)
}

export const holly: Make = (d) => {
  const k = new Kit(107, d)
  const lumps = spire(0.35, 4.9, 1.45, 6, 0.78)
  k.trunk(1, 0.09, [], '#77736a')
  k.crown(lumps, { count: 6400, length: 0.13, width: 0.55, colours: ['#1d4429', '#3b6b3c'], core: '#14301d', droop: 0.15 })
  berries(k, lumps, 120, 0.035, ['#b3161c', '#dc3a2c'], 4)
  return k.finish(5, 3)
}

export const olive: Make = (d) => {
  const k = new Kit(108, d)
  const lumps = treeShape(k, 1.1, 2.9, 0.95, 8)
  k.trunk(1.4, 0.09, lumps, '#857a6b', 0.09)
  k.crown(lumps, { count: 5200, length: 0.1, width: 0.2, colours: ['#6d7f5c', '#a9b795'], core: '#4a5a43', droop: 0.05 })
  berries(k, lumps, 50, 0.018, ['#3d2f45', '#6b7a3a'], 2)
  return k.finish(3, 2)
}

export const bay: Make = (d) => {
  const k = new Kit(109, d)
  // Clipped to a ball on a bare stem.
  const lumps: Lump[] = [{ at: v(0, 1.52, 0), wide: 0.45, tall: 0.45 }]
  k.trunk(1.3, 0.028, [], '#6a5a48', 0.015)
  k.crown(lumps, { count: 5200, length: 0.085, width: 0.4, colours: ['#2f5a30', '#5d8740'], core: '#1f3f22', droop: 0.05 })
  return k.finish(2, 0.95)
}

export const leylandii: Make = (d) => {
  const k = new Kit(110, d)
  const lumps = spire(0.1, 5.9, 1.2, 11, 0.6)
  k.trunk(1, 0.12, [], '#6b4d38')
  k.crown(lumps, { count: 7200, length: 0.2, width: 0.26, colours: ['#2f5f36', '#6a9148'], core: '#1f4127', droop: -0.45 })
  return k.finish(6, 2.4)
}

/** Red Robin's scarlet young shoots over dark leaves. */
const redRobin = (k: Kit, lumps: Lump[], leaves: number, tufts: number): void => {
  k.crown(lumps, { count: leaves, length: k.pick(0.11, 0.1, 0.07), width: k.pick(0.4, 0.45, 0.6), colours: ['#2f5a30', '#55803c'], core: '#223f24', droop: 0 })
  for (const s of k.spots(lumps, k.pick(tufts, Math.ceil(tufts * 0.55), Math.ceil(tufts * 0.22)), -0.6)) tuft(k, s.p, s.n, 6, 0.1, ['#a01f22', '#d6452f'])
}

export const photiniaTree: Make = (d) => {
  const k = new Kit(111, d)
  // A full, upright head on a clear stem.
  const lumps = dome(k, 1.35, 3.45, 0.9, 16, 0.4)
  k.trunk(1.8, 0.05, lumps, '#6b5648', 0.02)
  redRobin(k, lumps, 4600, 420)
  return k.finish(3.5, 1.8)
}

export const photiniaPleached: Make = (d) => {
  const k = new Kit(112, d)
  // Trained flat: a clipped panel along x on a clear stem of about 1.8 m, on horizontal tiers of branches.
  const [low, high, half] = [1.95, 3, 0.55]
  const lumps: Lump[] = []
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    lumps.push({ at: v(-half + (2 * half * col) / 4, low + ((high - low) * row) / 3, k.r(-0.015, 0.015)), wide: 0.2 * k.r(0.96, 1.04), tall: 0.22 * k.r(0.96, 1.04) })
  }
  k.stem([v(0, 0, 0), v(0.012, 1, 0.008), v(0, 1.9, 0), v(0, 3, 0)], 0.042, 0.018, '#6b5648')
  redRobin(k, lumps, 4400, 380)
  return k.finish(3.2, 1.5)
}

/** A shrub in leaf to the ground, with something at spots over its outside. */
const bush = (seed: number, d: Detail, o: { height: number; spread: number; around?: number; count: number; length: number; width: number; colours: Pair; core: string; droop?: number; kind?: 'maple' | 'three' }, spots?: (k: Kit, lumps: Lump[]) => void): BufferGeometry => {
  const k = new Kit(seed, d)
  const lumps = dome(k, -0.12 * o.height, o.height * 0.96, o.spread / 2, o.around ?? 12, 0.42)
  k.crown(lumps, { ...o, droop: o.droop ?? 0.15 })
  spots?.(k, lumps)
  return k.finish(o.height, o.spread)
}

export const rose: Make = (d) =>
  bush(201, d, { height: 1.2, spread: 1, count: 3000, length: 0.065, width: 0.6, colours: ['#2f5a30', '#55803f'], core: '#223f24' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(46, 42, 32), -0.2)) k.bloom(s.p, s.n.clone().lerp(UP, 0.3).normalize(), 0.115, { petals: 6, rings: 4, open: 0.75, wide: 1, colours: ['#a8163a', '#dd4668'] })
  })

export const hydrangea: Make = (d) =>
  bush(202, d, { height: 1.4, spread: 1.5, count: 2200, length: 0.13, width: 0.65, colours: ['#3f7040', '#6b9a4c'], core: '#2a4a2a' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(44, 42, 30), -0.1)) {
      const dir = s.n.clone().lerp(UP, 0.35).normalize()
      const pinkish = k.r()
      const colours: Pair = pinkish > 0.6 ? ['#8f7fd0', '#c6b2ea'] : ['#5f86d8', '#a9c4f2']
      k.head(s.p.clone().addScaledVector(dir, -0.05), dir, 0.15, 0.1, colours, { florets: 90, bit: 0.036 })
    }
  })

export const rhododendron: Make = (d) =>
  bush(203, d, { height: 2, spread: 2, count: 2700, length: 0.15, width: 0.34, colours: ['#2c5230', '#4f7a3e'], core: '#1f3a23' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(58, 52, 36), -0.35)) {
      const dir = s.n.clone().lerp(UP, 0.3).normalize()
      if (d === 0) {
        // A truss: open trumpets in a ball.
        for (let i = 0; i < 11; i++) {
          const y = 1 - i / 11
          const out = heading(i * GOLDEN).multiplyScalar(Math.sqrt(1 - y * y)).add(v(0, y, 0)).applyQuaternion(rotation(dir))
          k.bloom(s.p.clone().addScaledVector(out, 0.06), out, 0.095, { petals: 5, open: 0.7, wide: 0.95, colours: ['#a92f78', '#e27ab4'] })
        }
      } else k.head(s.p.clone().addScaledVector(dir, -0.04), dir, 0.17, 0.11, ['#b13d82', '#e27ab4'])
    }
  })

export const camellia: Make = (d) =>
  bush(204, d, { height: 2.2, spread: 1.7, count: 4600, length: 0.1, width: 0.55, colours: ['#1f4a2b', '#3f7038'], core: '#173520' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(105, 80, 50), -0.6)) k.bloom(s.p, s.n, 0.13, { petals: 7, rings: 3, open: 0.85, wide: 1, colours: ['#d02f55', '#f07a92'], eye: '#e8c04a', eyeSize: 0.16 })
  })

export const box: Make = (d) => {
  const k = new Kit(207, d)
  // Clipped to a ball.
  k.crown([{ at: v(0, 0.42, 0), wide: 0.45, tall: 0.45 }], { count: 6500, length: 0.032, width: 0.6, colours: ['#3c6a31', '#76994a'], core: '#27481f', droop: 0 })
  return k.finish(0.85, 0.9)
}

export const viburnum: Make = (d) =>
  bush(210, d, { height: 1.8, spread: 1.8, count: 4800, length: 0.085, width: 0.5, colours: ['#2c5533', '#4d7c40'], core: '#1f3d25' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(95, 80, 44), -0.4)) k.head(s.p.clone().addScaledVector(s.n, -0.02), s.n, 0.06, 0.075, ['#f6e3e4', '#ffffff'], { florets: 34, bit: 0.032 })
  })

export const hebe: Make = (d) =>
  bush(211, d, { height: 0.8, spread: 1, count: 5200, length: 0.045, width: 0.4, colours: ['#4a7a4a', '#83a568'], core: '#33553a', droop: -0.1 }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(80, 60, 36), -0.1)) k.head(s.p, s.n.clone().lerp(UP, 0.4).normalize(), 0.09, 0.016, ['#7a4fb0', '#cdb5ea'], { florets: 34, taper: 0.8, bit: 0.013 })
  })

export const pieris: Make = (d) =>
  bush(212, d, { height: 1.5, spread: 1.4, count: 3600, length: 0.09, width: 0.34, colours: ['#2f5e34', '#5a8a42'], core: '#234427', droop: 0 }, (k, lumps) => {
    // Fiery new leaves at the tips, and hanging sprays of small white bells.
    for (const s of k.spots(lumps, k.pick(130, 80, 46), 0)) tuft(k, s.p, s.n, 7, 0.072, ['#c23425', '#ea7a4c'])
    for (const s of k.spots(lumps, k.pick(46, 34, 20), -0.1)) {
      for (let i = 0; i < k.pick(3, 2, 1); i++) k.head(s.p.clone().add(k.jitter(0.03)), DOWN.clone().add(k.jitter(0.35)).addScaledVector(s.n, 0.5).normalize(), 0.12, 0.016, ['#efe9da', '#ffffff'], { florets: 18, taper: 0.7, bit: 0.018 })
    }
  })

export const photinia: Make = (d) =>
  bush(213, d, { height: 2.5, spread: 1.9, count: 4600, length: 0.12, width: 0.4, colours: ['#2f5a30', '#55803c'], core: '#223f24', droop: 0 }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(430, 240, 90), -0.3)) tuft(k, s.p, s.n, 6, 0.105, ['#a01f22', '#d6452f'])
  })

export const choisya: Make = (d) =>
  bush(214, d, { height: 1.5, spread: 1.6, count: 2700, length: 0.075, width: 0.34, colours: ['#5f9238', '#a3c351'], core: '#3f6428', kind: 'three' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(110, 80, 40), -0.2)) for (let i = 0; i < k.pick(3, 1, 1); i++) k.bloom(s.p.clone().add(k.jitter(i * 0.025)), s.n, k.pick(0.055, 0.08, 0.1), { petals: 5, colours: ['#fbfbf0', '#ffffff'], eye: '#e6d873' })
  })

export const skimmia: Make = (d) =>
  bush(216, d, { height: 1, spread: 1, count: 3400, length: 0.085, width: 0.38, colours: ['#34622f', '#5f8a3f'], core: '#264623', droop: -0.1 }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(48, 40, 28), 0)) k.head(s.p, s.n.clone().lerp(UP, 0.5).normalize(), 0.085, 0.042, ['#8f2436', '#d4596a'], { florets: 44, taper: 0.6, bit: 0.017 })
  })

/** A rosette of young leaves at the end of a shoot. */
function tuft(k: Kit, at: Vector3, n: Vector3, count: number, length: number, colours: Pair): void {
  const q = rotation(n)
  const many = k.pick(count, 4, 2)
  for (let i = 0; i < many; i++) {
    const dir = heading(i * GOLDEN).multiplyScalar(0.75).add(v(0, 0.65, 0)).applyQuaternion(q).normalize()
    k.leaf(at.clone().addScaledVector(n, -0.03), dir, n.clone().add(k.jitter(0.2)).normalize(), length * k.pick(1, 1.25, 1.6), k.pick(0.36, 0.45, 0.6), mix(colours[0], colours[1], k.r()))
  }
}

/** Turns "up" to face `n`. */
function rotation(n: Vector3): Quaternion {
  return new Quaternion().setFromUnitVectors(UP, n)
}

/** Long shoots from the ground that arch over; `along` dresses each one. */
const wands = (k: Kit, count: number, height: number, reach: number, colour: string, thick: number, along: (at: (t: number) => Vector3, out: Vector3, i: number) => void): void => {
  const n = k.pick(count, Math.ceil(count * 0.75), Math.ceil(count * 0.4))
  for (let i = 0; i < n; i++) {
    const f = Math.sqrt((i + 0.5) / n)
    const out = heading(i * GOLDEN)
    const tall = height * (1 - 0.42 * f * f) * k.r(0.88, 1)
    const at = (t: number) => out.clone().multiplyScalar(0.08 * f + reach * f * t ** 1.4 * 1.05).add(v(0, tall * (1.5 * t - 0.5 * t * t) * (1 - 0.18 * f * t * t * t), 0))
    k.stem(k.pick([0, 0.2, 0.4, 0.6, 0.8, 1], [0, 0.4, 1], [0, 1]).map(at), thick, thick * 0.3, colour, k.pick(4, 3, 3))
    along(at, out, i)
  }
}
/** Pairs of leaves up a shoot from `from` to its end. */
const leafy = (k: Kit, at: (t: number) => Vector3, from: number, pairs: number, length: number, width: number, colours: Pair, droop = 0.2): void => {
  const n = k.pick(pairs, Math.ceil(pairs * 0.5), Math.ceil(pairs * 0.16))
  const long = length * k.pick(1, 1.35, 2.1)
  for (let i = 0; i < n; i++) {
    const t = from + (1 - from) * ((i + 0.5) / n)
    const p = at(t)
    const turn = k.r(0, 6.3)
    for (const s of [0, Math.PI]) {
      const dir = heading(turn + s).add(v(0, 0.35 - droop * 2, 0)).normalize()
      const n2 = p.clone().setY(0).normalize().multiplyScalar(0.6).add(UP).normalize()
      k.leaf(p, dir, n2, long * k.r(0.8, 1.1), width, shade(mix(colours[0], colours[1], k.r()), 0.05 * t - 0.03))
    }
  }
}

export const buddleja: Make = (d) => {
  const k = new Kit(205, d)
  wands(k, 44, 2.3, 1.15, '#7d6a52', 0.018, (at, out) => {
    leafy(k, at, 0.2, 34, 0.18, 0.24, ['#57794f', '#8aa37a'], 0.3)
    k.head(at(0.97), out.clone().multiplyScalar(0.75).add(UP).normalize(), 0.3, 0.045, ['#6b3fa0', '#a479d6'], { florets: 100, taper: 1, bit: 0.03 })
    if (d === 0) for (const s of [-1, 1]) k.head(at(0.9), out.clone().applyAxisAngle(UP, s).multiplyScalar(0.8).add(UP).normalize(), 0.17, 0.03, ['#6b3fa0', '#a479d6'], { florets: 44, taper: 1, bit: 0.026 })
  })
  return k.finish(2.5, 2.4)
}

export const forsythia: Make = (d) => {
  const k = new Kit(208, d)
  wands(k, 60, 1.95, 1, '#8a7048', 0.012, (at) => {
    const n = k.pick(46, 24, 11)
    for (let i = 0; i < n; i++) {
      const t = 0.14 + 0.86 * ((i + 0.5) / n)
      const dir = heading(k.r(0, 6.3)).add(v(0, k.r(-0.3, 0.5), 0)).normalize()
      k.bloom(at(t).addScaledVector(dir, 0.02), dir, k.pick(0.066, 0.1, 0.17), { petals: 4, open: 0.75, wide: 0.55, pointed: true, colours: ['#e8b51c', '#fbdf4a'] })
    }
  })
  return k.finish(2, 2)
}

export const lilac: Make = (d) => {
  const k = new Kit(209, d)
  const lumps = dome(k, 0.5, 2.85, 1.2, 9)
  for (let i = 0; i < 4; i++) k.stem([heading(i * 1.6).multiplyScalar(0.12), heading(i * 1.6).multiplyScalar(0.3).add(v(0, 0.8, 0)), heading(i * 1.6).multiplyScalar(0.5).add(v(0, 1.6, 0))], 0.045, 0.02, '#7b6c5f')
  k.crown(lumps, { count: 3300, length: 0.12, width: 0.68, colours: ['#46743f', '#74a04f'], core: '#2c4c2a' })
  for (const s of k.spots(lumps, k.pick(62, 54, 36), -0.1)) {
    const dir = s.n.clone().lerp(UP, 0.5).normalize()
    k.head(s.p.clone().addScaledVector(dir, -0.04), dir, 0.26, 0.075, ['#8a62b4', '#cfaee4'], { florets: 78, taper: 1, bit: 0.036 })
  }
  return k.finish(3, 2.5)
}

export const fuchsia: Make = (d) =>
  bush(206, d, { height: 1.1, spread: 1.1, count: 3600, length: 0.06, width: 0.5, colours: ['#3f7339', '#6e9a49'], core: '#2b4f29' }, (k, lumps) => {
    for (const s of k.spots(lumps, k.pick(110, 80, 40), -0.5)) {
      const p = s.p.clone().addScaledVector(s.n, 0.02)
      if (d === 2) k.card(p, s.n, 0.075, c('#c9284f'), UP, 1.7)
      else {
        // Red wings over a purple bell.
        k.spindle(p.clone().add(v(0, 0.022, 0)), DOWN, 0.05, 0.009, c('#d42a4c'), 4)
        k.bloom(p.clone().add(v(0, -0.022, 0)), UP, 0.085, { petals: 4, open: 0.92, wide: 0.6, pointed: true, colours: ['#cf2446', '#f0506e'] })
        k.bell(p.clone().add(v(0, -0.024, 0)), DOWN, 0.045, 0.017, c('#7a3cb4'))
      }
    }
  })

export const rosemary: Make = (d) => {
  const k = new Kit(215, d)
  wands(k, 70, 0.95, 0.42, '#7c705a', 0.006, (at) => {
    // Needles close along each upright shoot.
    leafy(k, at, 0.06, 58, 0.055, 0.17, ['#4f6b4c', '#8b9f7c'], -0.25)
    if (d === 2) k.spindle(at(0.4), at(1).sub(at(0.45)).normalize(), 0.42, 0.035, c('#6e8462'), 3)
    if (d < 2) for (let i = 0; i < k.pick(9, 4, 0); i++) k.card(at(k.r(0.5, 0.95)).add(k.jitter(0.012)), heading(k.r(0, 6.3)).add(UP).normalize(), 0.024, mix('#7089d0', '#a9b8ee', k.r()))
  })
  return k.finish(1, 0.9)
}

/** A wooden obelisk for a climber: four posts drawn together at the top, with rails. */
function obelisk(k: Kit, height: number, half: number): void {
  const wood = '#8a6a48'
  const corner = (i: number, t: number) => heading(i * (Math.PI / 2) + Math.PI / 4).multiplyScalar(half * Math.SQRT2 * (1 - 0.72 * t)).add(v(0, height * t, 0))
  for (let i = 0; i < 4; i++) k.stem([corner(i, 0), corner(i, 1)], 0.018, 0.016, wood, k.pick(4, 4, 3))
  if (k.d < 2) for (const t of [0.12, 0.38, 0.64, 0.9]) for (let i = 0; i < 4; i++) k.stem([corner(i, t), corner(i + 1, t)], 0.01, 0.01, wood, 3)
  k.ball(v(0, height + 0.02, 0), 0.045, c(wood))
}
/** Foliage climbing it, uneven, and thinner near the ground. */
const climbing = (k: Kit, height: number, radius: number, lumps: number): Lump[] =>
  Array.from({ length: lumps }, (_, i) => {
    const t = (i + 0.4) / lumps
    return { at: heading(i * GOLDEN).multiplyScalar(radius * 0.38).add(v(0, height * (0.1 + 0.86 * t), 0)), wide: radius * (0.78 - 0.34 * t) * k.r(0.85, 1.1), tall: (height / lumps) * k.r(1.6, 2.2) }
  })

export const clematis: Make = (d) => {
  const k = new Kit(301, d)
  obelisk(k, 2, 0.26)
  const lumps = climbing(k, 1.95, 0.42, 11)
  k.crown(lumps, { count: 2600, length: 0.07, width: 0.55, colours: ['#3f6f38', '#719a4c'], core: '#2c4e2a' })
  for (const s of k.spots(lumps, k.pick(85, 70, 44), -0.8)) k.bloom(s.p.clone().addScaledVector(s.n, 0.015), s.n, 0.125, { petals: 6, open: 0.95, wide: 0.75, pointed: true, colours: ['#4b2a8e', '#8a62cf'], eye: '#efe6b0', eyeSize: 0.2 })
  return k.finish(2.1, 0.9)
}

export const honeysuckle: Make = (d) => {
  const k = new Kit(303, d)
  obelisk(k, 2, 0.26)
  const lumps = climbing(k, 1.95, 0.44, 11)
  k.crown(lumps, { count: 3000, length: 0.07, width: 0.55, colours: ['#47743d', '#7da154'], core: '#2f512c' })
  for (const s of k.spots(lumps, k.pick(56, 46, 40), -0.6)) {
    if (d === 2) { k.card(s.p, s.n, 0.13, c('#f0cf8d')); continue }
    // A whorl of narrow trumpets, pink in bud and cream when open.
    const q = rotation(s.n)
    for (let i = 0; i < k.pick(10, 6, 0); i++) {
      const dir = heading(i * GOLDEN).multiplyScalar(0.95).add(v(0, 0.55, 0)).applyQuaternion(q).normalize()
      k.bell(s.p, dir, 0.062, 0.011, i % 3 === 0 ? c('#d9628a') : c('#f0a07a'), c('#fbeab4'))
    }
  }
  return k.finish(2.1, 0.9)
}

export const ivy: Make = (d) => {
  const k = new Kit(304, d)
  obelisk(k, 2, 0.26)
  k.crown(climbing(k, 2, 0.42, 14), { count: 3800, length: 0.068, width: 0.42, colours: ['#23492a', '#4f7a3c'], core: '#1b3620', kind: 'three', droop: 0.55 })
  return k.finish(2.1, 0.9)
}

export const starJasmine: Make = (d) => {
  const k = new Kit(305, d)
  obelisk(k, 2, 0.26)
  const lumps = climbing(k, 1.98, 0.43, 12)
  k.crown(lumps, { count: 4300, length: k.pick(0.065, 0.065, 0.05), width: 0.5, colours: ['#2a5630', '#528342'], core: '#264a2a', droop: 0.2 })
  // Small white pinwheels, in clusters.
  for (const s of k.spots(lumps, k.pick(150, 105, 90), -0.8)) {
    for (let i = 0; i < k.pick(3, 2, 1); i++) {
      k.bloom(s.p.clone().addScaledVector(s.n, 0.02).add(k.jitter(i * 0.018)), s.n.clone().add(k.jitter(0.3)).normalize(), k.pick(0.055, 0.065, 0.085), { petals: 5, open: 0.95, wide: 0.6, colours: ['#fdfcf2', '#ffffff'], eye: '#e9d98a', eyeSize: 0.2 })
    }
  }
  return k.finish(2.1, 0.9)
}

export const wisteria: Make = (d) => {
  const k = new Kit(302, d)
  // Trained as a small standard: a stout post and a twisted stem under an umbrella of leaves and flowers.
  k.stem([v(0.06, 0, 0), v(0.06, 1.7, 0)], 0.035, 0.035, '#8a6a48', 4)
  const twist = k.pick(14, 7, 2)
  k.stem(Array.from({ length: twist + 1 }, (_, i) => heading(i * (9 / twist)).multiplyScalar(0.05).add(v(0.06, (1.75 * i) / twist, 0))), 0.035, 0.025, '#77685a')
  const lumps = Array.from({ length: 8 }, (_, i): Lump => ({ at: heading(i * GOLDEN).multiplyScalar(i === 0 ? 0 : 0.58).add(v(0, i === 0 ? 1.98 : 1.85, 0)), wide: i === 0 ? 0.55 : 0.42, tall: 0.25 }))
  k.crown(lumps, { count: 2200, length: 0.12, width: 0.28, colours: ['#6a9443', '#a3bd62'], core: '#567a3a', droop: 0.5 })
  const n = k.pick(80, 66, 36)
  for (let i = 0; i < n; i++) {
    const p = heading(i * GOLDEN).multiplyScalar(0.95 * Math.sqrt((i + 0.5) / n)).add(v(0, 1.72 + k.r(-0.05, 0.06), 0))
    k.head(p, DOWN.clone().add(k.jitter(0.08)).normalize(), k.r(0.32, 0.46), 0.05, ['#8b6cc6', '#cdb9ee'], { florets: 62, taper: 1, bit: 0.036 })
  }
  return k.finish(2.2, 2)
}
