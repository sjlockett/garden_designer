import { describe, expect, it } from 'vitest'
import { newArea } from '../areas/areas'
import { newLine } from '../lines/lines'
import { newItem } from '../objects/items'
import { newPlant } from '../objects/plant'
import { stressDesign } from '../objects/stress'
import type { GardenObject, Item } from '../objects/types'
import { newPond } from '../ponds/ponds'
import { pondShape, pondVolume } from '../ponds/shape'
import { deriveEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { formatLitres } from '../units/units'
import { box, fixtureDesign, patio, terrace } from '../walk/fixtures'
import { barriersFor, gapsAround } from './gaps'
import { snapToTarget, type Project } from './snap'
import { tapeText, type TapePoint } from './tape'
import { snapTargets } from './targets'

const flat = (extra: Partial<Design> = {}): Design => ({ ...fixtureDesign([]), existing: { atHouse: 0, fall: 0 }, ...extra })
const targetsOf = (d: Design) => snapTargets(d, deriveEdges(d))

describe('tape text', () => {
  it('gives the level distance, and the height difference if there is one', () => {
    const a = { x: 0, y: 0, z: 0 }
    expect(tapeText(a, { x: 3, y: 0.004, z: 4 })).toBe('5.00 m')
    expect(tapeText(a, { x: 3, y: -0.45, z: 4 })).toBe('5.00 m · 45 cm lower')
    expect(tapeText(a, { x: 0.3, y: 1.2, z: 0 })).toBe('30 cm · 1.20 m higher')
  })
})

describe('snapping', () => {
  /** Looking straight down, 100 pixels to the metre. */
  const above: Project = (p) => ({ x: p.x * 100, y: p.z * 100, w: 1 })
  const snap = (d: Design, x: number, z: number, project = above) => snapToTarget(targetsOf(d), project, { x: x * 100, y: z * 100 })

  it('catches corners before edges, and nothing far away', () => {
    expect(snap(flat(), 4.95, 3.92)).toEqual({ x: 5, y: 0, z: 4 })
    expect(snap(flat(), 1.23, 3.95)).toEqual({ x: 1.23, y: 0, z: 4 })
    expect(snap(flat(), 1.23, 3.8)).toBeNull()
  })

  it('catches everything in the garden, at its own height', () => {
    const d = fixtureDesign([terrace('t', box(-5, -4, 5, -1), 0.5)])
    d.areas = [{ ...newArea('raised-bed', 'a1', 1, box(-4, 0, -3, 1)), name: 'bed' }]
    d.ponds = [newPond('o1', 1, box(0, 0, 2, 2))]
    d.lines = [newLine('fence', 'l1', 1, [{ x: 3, z: 0 }, { x: 3, z: 3 }], false)]
    d.objects = [newItem('table', 'i1', 1, { x: 0, z: -2.5 }), newPlant('p1', 1, { x: -1.5, z: 3 }, 'shrub'), newItem('parasol', 'i2', 1, { x: -3, z: 2.5 })]
    for (const [x, z] of [[5, -1], [-4, 0], [0, 0], [-0.3, -0.3], [2.95, 1.5], [-0.8, -2.95], [-1.5, 3], [-3, 2.5]]) {
      const hit = snap(d, x + 0.02, z)
      expect([hit?.x, hit?.z].map((v) => Number(v?.toFixed(3)))[0], `${x},${z}`).toBeCloseTo(x, 1)
      expect(hit?.z).toBeCloseTo(z, 2)
    }
    expect(snap(d, 5, -1)?.y).toBeCloseTo(0.5, 9)
    expect(snap(d, -0.8, -2.95)?.y).toBeCloseTo(0.5, 9)
  })

  it('pointing at the top of a shed measures from its foot', () => {
    const shed = newItem('shed', 'i1', 1, { x: 0, z: 0 })
    /** From the side: height is up the screen. */
    const side: Project = (p) => ({ x: p.x * 100, y: -p.y * 100 + p.z, w: 1 })
    const hit = snapToTarget(targetsOf(flat({ objects: [shed] })), side, { x: -120, y: -230 })
    expect(hit).toMatchObject({ x: -1.2, y: 0 })
  })

  it('finds the right spot on an edge that runs away from, and behind, the camera', () => {
    /** A camera at the origin, 1 m up, looking along +z. */
    const eye: Project = (p) => ({ x: p.x * 500, y: (p.y - 1) * 500, w: p.z })
    const edge = (z0: number, z1: number): [TapePoint, TapePoint] => [{ x: 1, y: 0, z: z0 }, { x: 1, y: 0, z: z1 }]
    for (const [z0, z1] of [[1, 11], [-20, 11], [11, -20]]) {
      const [a, b] = edge(z0, z1).map((p) => ({ at: p, from: p }))
      const aim = eye({ x: 1, y: 0, z: 4 })
      const hit = snapToTarget({ corners: [a, b], edges: [[a, b]] }, eye, { x: aim.x / aim.w, y: aim.y / aim.w })
      expect(hit?.z, `${z0}..${z1}`).toBeCloseTo(4, 6)
    }
    const [a, b] = edge(-5, -1).map((p) => ({ at: p, from: p }))
    expect(snapToTarget({ corners: [a, b], edges: [[a, b]] }, eye, { x: 0, y: 0 })).toBeNull()
  })
})

describe('gaps', () => {
  /** Distances on the sides facing +x, -x, +z, -z for an unturned object. */
  const gaps = (o: GardenObject, extra: Partial<Design> = {}) => {
    const d = flat({ ...extra, objects: [...(extra.objects ?? []), o] })
    return gapsAround(o, d.boundary, barriersFor(d, deriveEdges(d), o.id)).map((g) => Number(g.distance.toFixed(4)))
  }
  const bench = (x: number, z: number, o: Partial<Item> = {}) => ({ ...newItem('bench', 'me', 1, { x, z }), ...o })

  it('reach the plot boundary from each side', () => {
    expect(gaps(bench(0, 0))).toEqual([4.25, 4.25, 3.7, 3.7])
    expect(gaps(bench(0, 0, { rotation: 90 }))).toEqual([3.25, 3.25, 4.7, 4.7])
  })

  it('stop at furniture, fences, beds, ponds and plants, but not at flat areas or small plants', () => {
    const table = newItem('table', 'i1', 1, { x: 3, z: 0.6 })
    expect(gaps(bench(0, 0), { objects: [table] })[0]).toBeCloseTo(1.45, 9)
    expect(gaps(bench(0, 0), { objects: [{ ...table, position: { x: 3, z: 0.75 } }] })[0]).toBe(4.25)
    expect(gaps(bench(0, 0), { lines: [newLine('fence', 'l1', 1, [{ x: -2, z: -3 }, { x: -2, z: 3 }], false)] })[1]).toBeCloseTo(1.2, 9)
    expect(gaps(bench(0, 0), { areas: [newArea('raised-bed', 'a1', 1, box(-1, 1, 1, 2))] })[2]).toBeCloseTo(0.7, 9)
    expect(gaps(bench(0, 0), { areas: [newArea('path', 'a1', 1, box(-1, 1, 1, 2))] })[2]).toBeCloseTo(3.7, 9)
    expect(gaps(bench(0, 0), { ponds: [newPond('o1', 1, box(-1, 1, 1, 3))] })[2]).toBeCloseTo(0.4, 9)
    const shrub = { ...newPlant('p1', 1, { x: 0, z: 2 }, 'shrub'), spread: 1, height: 1 }
    expect(gaps(bench(0, 0), { objects: [shrub] })[2]).toBeCloseTo(1.2, 9)
    expect(gaps(bench(0, 0), { objects: [{ ...shrub, height: 0.3 }] })[2]).toBeCloseTo(3.7, 9)
  })

  it('stop at a retaining wall', () => {
    const d = { ...fixtureDesign([patio()]), objects: [bench(0, -2.5)] }
    const found = gapsAround(d.objects[0], d.boundary, barriersFor(d, deriveEdges(d), 'me'))
    expect(found[2].distance).toBeCloseTo(1, 6)
  })

  it('skip what the object overlaps, but measure inside a bed or pond', () => {
    const chair = newItem('chair', 'me', 1, { x: 0, z: 0.4 })
    expect(gaps(chair, { objects: [newItem('table', 'i1', 1, { x: 0, z: 0 })] })).toHaveLength(4)
    expect(gaps(chair, { objects: [newItem('table', 'i1', 1, { x: 0, z: 0 })] })[3]).toBeCloseTo(4.125, 6)
    const lily = { ...newPlant('me', 1, { x: 0.5, z: 1 }, 'lily'), spread: 0.6 }
    expect(gaps(lily, { ponds: [newPond('o1', 1, box(0, 0, 3, 3))] })).toEqual([2.2, 0.2, 1.7, 0.7])
  })

  it('stay quick in the test garden', () => {
    const d = stressDesign()
    const o = d.objects.find((x) => x.kind === 'item')!
    const barriers = barriersFor(d, deriveEdges(d), o.id)
    const start = performance.now()
    for (let i = 0; i < 20; i++) gapsAround({ ...o, position: { x: i / 10, z: 0 } }, d.boundary, barriers)
    expect((performance.now() - start) / 20).toBeLessThan(8)
  })
})

describe('pond volume', () => {
  const volume = (depth: number, outline = box(0, 0, 3, 3)) => {
    const d = flat()
    return pondVolume(pondShape(d, deriveEdges(d), { ...newPond('o1', 1, outline), depth }))
  }

  it('fills an upright pond to 5 cm below the edge', () => {
    expect(volume(0.35)).toBeCloseTo(9 * 0.3, 9)
  })

  it('leaves out the shelf and the leaning sides', () => {
    // Slices 0.1 mm deep through the same square pond.
    let sum = 0
    for (let y = 0.05; y < 0.6; y += 0.0001) {
      const inset = y < 0.25 ? 0.2 * y : 0.35 + 0.2 * (y - 0.25)
      sum += (3 - 2 * inset) ** 2 * 0.0001
    }
    expect(volume(0.6)).toBeCloseTo(sum, 2)
  })

  it('is shown in round litres', () => {
    expect(formatLitres(3.4567)).toBe('about 3,460 litres')
    expect(formatLitres(0.2345)).toBe('about 235 litres')
  })
})
