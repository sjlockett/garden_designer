import { describe, expect, it } from 'vitest'
import { itemLayout } from '../objects/ground'
import { BENCH_SEAT, ITEM_SPECS, newItem, STRUCTURE_FLOOR } from '../objects/items'
import type { Item, ItemType } from '../objects/types'
import { deriveEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { fixtureDesign } from '../walk/fixtures'
import { batchParts, itemParts, rangesToRewrite, type ItemPart } from './itemParts'

describe('itemParts', () => {
  describe('bench parts match the M4 benchPartTransforms', () => {
    const bench = { ...newItem('bench', 'i1', 1, { x: 5, z: 5 }), width: 2 }
    // M4 tests used a seat top at y = 1, so the layout's base is 1 - BENCH_SEAT.
    const layoutAt = (g: number[]) => ({
      baseY: 1 - BENCH_SEAT,
      supports: g.map((groundY, i) => ({ p: { x: 5 + i, z: 5 }, groundY }))
    })
    const slats = (parts: ReturnType<typeof itemParts>) => parts.slice(0, 4)
    const back = (parts: ReturnType<typeof itemParts>) => parts[4]
    const legs = (parts: ReturnType<typeof itemParts>) => parts.slice(5)

    it('is 4 slats, a back and 4 legs, all wooden boxes', () => {
      const parts = itemParts(bench, layoutAt([0.5, 0.5, 0.5, 0.5]))
      expect(parts).toHaveLength(9)
      for (const p of parts) expect(p).toMatchObject({ shape: 'box', material: 'wood' })
    })

    it('puts the seat top at seatY', () => {
      const parts = itemParts(bench, layoutAt([0.5, 0.5, 0.5, 0.5]))
      for (const s of slats(parts)) expect(s.position.y + s.scale.y / 2).toBeCloseTo(1)
    })

    it('keeps the M4 slat, back and leg sizes', () => {
      const parts = itemParts(bench, layoutAt([0.5, 0.5, 0.5, 0.5]))
      const slatDepth = (0.6 - 0.1) / 4
      for (const s of slats(parts)) expect(s.scale).toEqual({ x: 2, y: 0.04, z: slatDepth * 0.85 })
      slats(parts).forEach((s, i) => expect(s.position.z).toBeCloseTo(5 - 0.3 + 0.05 + slatDepth * (i + 0.5)))
      const b = back(parts)
      expect(b.scale.x).toBe(2)
      expect(b.scale.y).toBeCloseTo(0.85 - 0.45)
      expect(b.scale.z).toBe(0.04)
      expect(b.position.y).toBeCloseTo(1 + 0.2)
      expect(b.position.z).toBeCloseTo(5 - 0.3 + 0.02)
      for (const l of legs(parts)) {
        expect(l.scale.x).toBe(0.06)
        expect(l.scale.z).toBe(0.06)
      }
    })

    it('makes legs over lower ground longer and reaching it', () => {
      const l = legs(itemParts(bench, layoutAt([0.5, 0.2, 0.5, 0.5])))
      expect(l[1].scale.y).toBeGreaterThan(l[0].scale.y)
      expect(l[1].position.y - l[1].scale.y / 2).toBeCloseTo(0.2)
      expect(l[1].position.y + l[1].scale.y / 2).toBeCloseTo(1 - 0.04)
      expect(l[1].position.x).toBe(6)
    })

    it('at 90 degrees runs the length along -z and spreads slats along x', () => {
      const s = slats(itemParts({ ...bench, rotation: 90 }, layoutAt([0, 0, 0, 0])))[0]
      expect(s.rotationY).toBeCloseTo(Math.PI / 2)
      // box local +x (length axis) maps to world (cos, -sin) = (0, -1)
      expect(Math.cos(s.rotationY)).toBeCloseTo(0)
      expect(-Math.sin(s.rotationY)).toBeCloseTo(-1)
      expect(s.position.z).toBeCloseTo(5)
      expect(Math.abs(s.position.x - 5)).toBeGreaterThan(0.1)
    })
  })

  describe('every type', () => {
    const TYPES = Object.keys(ITEM_SPECS) as ItemType[]
    const slope = (fall: number): Design => ({ ...fixtureDesign([]), existing: { atHouse: -0.15, fall } })
    /** The default item, then its smallest and largest editable sizes, at two rotations. */
    const sizes = (t: ItemType): Item[] => {
      const base = { ...newItem(t, 'i1', 1, { x: 0.3, z: 0.4 }), rotation: 30 }
      const { width, depth, height } = ITEM_SPECS[t].editable
      const pick = (r: readonly [number, number] | undefined, d: number, k: number) => (r === undefined ? d : r[k])
      return [
        base,
        ...[0, 1].map((k) => ({
          ...base,
          rotation: 200,
          width: pick(width, base.width, k),
          depth: pick(depth, base.depth, k),
          height: pick(height, base.height, k)
        }))
      ]
    }
    const signature = (parts: ItemPart[]) => parts.map((p) => `${p.shape}/${p.material}`).join(',')

    it('part count and shapes are the same for two sizes and two slopes of each type', () => {
      for (const t of TYPES) {
        const sigs = new Set<string>()
        for (const fall of [0, 3]) {
          const d = slope(fall)
          const e = deriveEdges(d)
          for (const item of sizes(t)) sigs.add(signature(itemParts(item, itemLayout(d, e, item))))
        }
        expect(sigs.size, t).toBe(1)
        expect([...sigs][0].length, t).toBeGreaterThan(0)
      }
    })

    it('every part has a positive size and a finite place', () => {
      const d = slope(3)
      const e = deriveEdges(d)
      for (const t of TYPES)
        for (const item of sizes(t))
          for (const p of itemParts(item, itemLayout(d, e, item))) {
            for (const v of [p.scale.x, p.scale.y, p.scale.z]) expect(v, t).toBeGreaterThan(0)
            for (const v of [p.position.x, p.position.y, p.position.z, p.rotationY]) expect(Number.isFinite(v), t).toBe(true)
          }
    })
  })

  const top = (p: ItemPart) => p.position.y + p.scale.y / 2
  const bottom = (p: ItemPart) => p.position.y - p.scale.y / 2
  /** A layout whose supports stand on the given grounds; the base is the highest. */
  const uneven = (g: number[]) => ({
    baseY: Math.max(...g),
    supports: g.map((groundY, i) => ({ p: { x: i * 0.3, z: i * 0.2 }, groundY }))
  })

  it('table top is at baseY + 0.75', () => {
    const layout = uneven([0.3, 0.1, 0.2, 0.25])
    const parts = itemParts(newItem('table', 'i1', 1, { x: 0, z: 0 }), layout)
    expect(top(parts[0])).toBeCloseTo(0.3 + 0.75)
    expect(Math.max(...parts.map(top))).toBeCloseTo(0.3 + 0.75)
    const legs = parts.slice(1)
    expect(legs).toHaveLength(4)
    legs.forEach((l, i) => {
      expect(bottom(l)).toBeCloseTo(layout.supports[i].groundY)
      expect(top(l)).toBeCloseTo(bottom(parts[0]))
    })
  })

  it('chair seat is at baseY + 0.45 and its back top at baseY + 0.9', () => {
    const layout = uneven([0.3, 0.1, 0.2, 0.25])
    const parts = itemParts(newItem('chair', 'i1', 1, { x: 0, z: 0 }), layout)
    expect(top(parts[0])).toBeCloseTo(0.3 + 0.45)
    expect(top(parts[1])).toBeCloseTo(0.3 + 0.9)
    const legs = parts.slice(2)
    expect(legs).toHaveLength(4)
    legs.forEach((l, i) => {
      expect(bottom(l)).toBeCloseTo(layout.supports[i].groundY)
      expect(top(l)).toBeCloseTo(bottom(parts[0]))
    })
  })

  it('lounger frame top is at baseY + 0.4, with a raised back rest at one end', () => {
    const lounger = newItem('lounger', 'i1', 1, { x: 0, z: 0 })
    const parts = itemParts(lounger, uneven([0.3, 0.1, 0.2, 0.25]))
    expect(top(parts[0])).toBeCloseTo(0.3 + 0.4)
    const back = parts[2]
    expect(top(back)).toBeGreaterThan(0.3 + 0.7)
    expect(Math.abs(back.position.x)).toBeGreaterThan(lounger.width / 4)
  })

  it('pergola posts reach their own ground and beams are level', () => {
    const pergola = { ...newItem('pergola', 'i1', 1, { x: 0, z: 0 }), height: 2.5 }
    const layout = uneven([0.4, 0.1, 0.0, 0.3])
    const parts = itemParts(pergola, layout)
    const posts = parts.slice(0, 4)
    posts.forEach((p, i) => {
      expect(bottom(p)).toBeCloseTo(layout.supports[i].groundY)
      expect(top(p)).toBeCloseTo(0.4 + 2.5)
      expect(p.position.x).toBeCloseTo(layout.supports[i].p.x)
    })
    const beams = parts.slice(4)
    expect(beams.length).toBeGreaterThan(0)
    for (const b of beams) expect(top(b)).toBeCloseTo(0.4 + 2.5)
  })

  it('parasol canopy top is at baseY + height', () => {
    const parasol = { ...newItem('parasol', 'i1', 1, { x: 1, z: 2 }), width: 3.2 }
    const parts = itemParts(parasol, uneven([0.2]))
    const canopy = parts.find((p) => p.shape === 'cone')!
    expect(canopy.material).toBe('fabric')
    expect(top(canopy)).toBeCloseTo(0.2 + 2.4)
    expect(canopy.scale.x).toBeCloseTo(3.2)
    expect(canopy.scale.z).toBeCloseTo(3.2)
    const pole = parts.find((p) => p.material === 'metal' && p.shape === 'cylinder')!
    expect(bottom(pole)).toBeCloseTo(0.2)
    expect(top(pole)).toBeGreaterThan(bottom(canopy))
    expect(pole.position.x).toBeCloseTo(1)
    expect(pole.position.z).toBeCloseTo(2)
  })

  it('shed ridge is at floor + height', () => {
    const shed = { ...newItem('shed', 'i1', 1, { x: 0, z: 0 }), height: 2.8 }
    const parts = itemParts(shed, uneven([0.5, 0.2, 0.3, 0.1, 0.35]))
    const roof = parts.find((p) => p.shape === 'gable' && p.material === 'roof')!
    expect(top(roof)).toBeCloseTo(0.5 + STRUCTURE_FLOOR + 2.8)
    expect(Math.max(...parts.map(top))).toBeCloseTo(0.5 + STRUCTURE_FLOOR + 2.8)
  })

  it('greenhouse is glass with a metal frame; the summerhouse front is glass with a paint frame', () => {
    const layout = uneven([0, 0, 0, 0, 0])
    const parts = (t: ItemType) => itemParts(newItem(t, 'i1', 1, { x: 0, z: 0 }), layout)
    expect(new Set(parts('greenhouse').map((p) => p.material))).toEqual(new Set(['glass', 'metal', 'stone']))
    expect(parts('greenhouse').find((p) => p.shape === 'gable')!.material).toBe('glass')
    expect(new Set(parts('summerhouse').map((p) => p.material))).toEqual(new Set(['glass', 'paint', 'roof', 'stone']))
  })

  it('the shed and summerhouse have a door standing proud of their front (local -z) face', () => {
    for (const t of ['shed', 'summerhouse'] as const) {
      const item = newItem(t, 'i1', 1, { x: 0, z: 0 })
      const parts = itemParts(item, uneven([0, 0, 0, 0, 0]))
      expect(parts.some((p) => p.position.z - p.scale.z / 2 < -item.depth / 2 - 1e-6 && p.scale.y > 1.5), t).toBe(true)
    }
  })

  /** A part's centre in the item's own frame (x along the width, z across the depth), undoing its turn. */
  const local = (item: Item, p: ItemPart) => {
    const t = (item.rotation * Math.PI) / 180
    const dx = p.position.x - item.position.x
    const dz = p.position.z - item.position.z
    return { x: dx * Math.cos(t) - dz * Math.sin(t), z: dx * Math.sin(t) + dz * Math.cos(t) }
  }
  /** Tall parts whose centres stand outside the item's walls: its door and door frame. */
  const doorParts = (item: Item) =>
    itemParts(item, uneven([0, 0, 0, 0, 0])).filter((p) => {
      const l = local(item, p)
      return p.scale.y > 1.5 && (Math.abs(l.x) > item.width / 2 || Math.abs(l.z) > item.depth / 2)
    })

  it('puts the greenhouse door on its -x gable end and the shed door on its -z front, at any rotation', () => {
    for (const rotation of [0, 70]) {
      const gh = { ...newItem('greenhouse', 'i1', 1, { x: 1, z: 2 }), rotation }
      const ghDoor = doorParts(gh)
      expect(ghDoor.length).toBeGreaterThan(0)
      for (const p of ghDoor) {
        const l = local(gh, p)
        expect(l.x).toBeLessThan(-gh.width / 2)
        expect(Math.abs(l.z)).toBeLessThan(gh.depth / 2)
      }
      const shed = { ...newItem('shed', 'i1', 1, { x: 1, z: 2 }), rotation }
      const shedDoor = doorParts(shed)
      expect(shedDoor.length).toBeGreaterThan(0)
      for (const p of shedDoor) {
        const l = local(shed, p)
        expect(l.z).toBeLessThan(-shed.depth / 2)
        expect(Math.abs(l.x)).toBeLessThan(shed.width / 2)
      }
    }
  })

  it('runs every roof ridge along the item width, also when the item is turned', () => {
    for (const t of ['shed', 'greenhouse', 'summerhouse'] as const) {
      // Width and depth clearly different, so a swapped scale.x / scale.z shows.
      const item = { ...newItem(t, 'i1', 1, { x: 1, z: 2 }), width: 3.5, depth: 2, rotation: 60 }
      const gables = itemParts(item, uneven([0, 0, 0, 0, 0])).filter((p) => p.shape === 'gable')
      const roof = gables.reduce((a, b) => (top(b) > top(a) ? b : a))
      // The unit gable's ridge runs along its local x; turned by rotationY about y, local x points to (cos, -sin).
      const half = roof.scale.x / 2
      const ends = [-1, 1].map((k) => ({
        x: roof.position.x + k * half * Math.cos(roof.rotationY),
        z: roof.position.z - k * half * Math.sin(roof.rotationY)
      }))
      // Each ridge end sits over the middle of one end wall: local (±width/2, 0).
      const a = (item.rotation * Math.PI) / 180
      ;[-1, 1].forEach((k, i) => {
        expect(ends[i].x, t).toBeCloseTo(item.position.x + ((k * item.width) / 2) * Math.cos(a))
        expect(ends[i].z, t).toBeCloseTo(item.position.z - ((k * item.width) / 2) * Math.sin(a))
      })
      expect(roof.scale.z, t).toBeGreaterThanOrEqual(item.depth)
      expect(roof.scale.z, t).toBeLessThan(item.width)
    }
  })

  it('lounger back rest is an upright slab at the -x end', () => {
    const lounger = newItem('lounger', 'i1', 1, { x: 0, z: 0 })
    const back = itemParts(lounger, uneven([0, 0, 0, 0]))[2]
    expect(back.shape).toBe('box')
    expect(back.scale.x).toBeLessThan(0.2)
    expect(back.scale.y).toBeGreaterThan(0.3)
    expect(back.position.x - back.scale.x / 2).toBeCloseTo(-lounger.width / 2, 1)
  })

  it('shed window is a dark inset, not glass', () => {
    const parts = itemParts(newItem('shed', 'i1', 1, { x: 0, z: 0 }), uneven([0, 0, 0, 0, 0]))
    expect(parts.some((p) => p.material === 'glass')).toBe(false)
    expect(parts[parts.length - 1].material).toBe('metal')
  })
})

describe('batchParts', () => {
  const part = (shape: ItemPart['shape'], material: ItemPart['material']): ItemPart => ({
    shape,
    material,
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    scale: { x: 1, y: 1, z: 1 }
  })

  it("batchParts records each item's contiguous range per key", () => {
    const a = [part('box', 'wood'), part('box', 'wood'), part('gable', 'roof')]
    const b = [part('box', 'wood'), part('cone', 'fabric')]
    const c = [part('box', 'wood'), part('box', 'wood'), part('box', 'wood'), part('gable', 'roof')]
    const batches = batchParts([{ id: 'a', parts: a }, { id: 'b', parts: b }, { id: 'c', parts: c }])
    expect([...batches.keys()]).toEqual(['box/wood', 'gable/roof', 'cone/fabric'])
    const wood = batches.get('box/wood')!
    expect(wood.parts).toEqual([a[0], a[1], b[0], c[0], c[1], c[2]])
    expect(wood.owners).toEqual(['a', 'a', 'b', 'c', 'c', 'c'])
    expect([...wood.ranges]).toEqual([['a', [0, 2]], ['b', [2, 1]], ['c', [3, 3]]])
    const roof = batches.get('gable/roof')!
    expect(roof.owners).toEqual(['a', 'c'])
    expect([...roof.ranges]).toEqual([['a', [0, 1]], ['c', [1, 1]]])
    expect([...batches.get('cone/fabric')!.ranges]).toEqual([['b', [0, 1]]])
  })
})

describe('rangesToRewrite', () => {
  const ranges = new Map<string, [number, number]>([['a', [0, 2]], ['b', [2, 1]], ['c', [3, 3]]])

  it('rangesToRewrite returns only the previous and next override ranges when inputs are unchanged', () => {
    expect(rangesToRewrite(true, ranges, null, 'c')).toEqual([[3, 3]])
    expect(rangesToRewrite(true, ranges, 'c', 'c')).toEqual([[3, 3]])
    expect(rangesToRewrite(true, ranges, 'c', 'a')).toEqual([[0, 2], [3, 3]])
    expect(rangesToRewrite(true, ranges, 'b', null)).toEqual([[2, 1]])
    // Ids with no parts in this batch (a plant, or an item with no part of this key) rewrite nothing.
    expect(rangesToRewrite(true, ranges, 'p1', 'x')).toEqual([])
    expect(rangesToRewrite(true, ranges, null, null)).toEqual([])
  })

  it("rangesToRewrite returns 'all' when inputs changed", () => {
    expect(rangesToRewrite(false, ranges, null, 'c')).toBe('all')
    expect(rangesToRewrite(false, ranges, 'a', 'a')).toBe('all')
    expect(rangesToRewrite(false, ranges, null, null)).toBe('all')
  })
})
