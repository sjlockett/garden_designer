import { describe, expect, it } from 'vitest'
import { ITEM_SPECS, itemAlong, itemCorners, newItem, overallFootprint, solidFootprints, supportPoints } from './items'
import type { ItemType } from './types'

const O = { x: 0, z: 0 }
const types = Object.keys(ITEM_SPECS) as ItemType[]

describe('items', () => {
  it("every spec's defaults lie inside its editable ranges", () => {
    for (const t of types) {
      const s = ITEM_SPECS[t]
      for (const k of ['width', 'depth', 'height'] as const) {
        const r = s.editable[k]
        if (r) {
          expect(s.size[k]).toBeGreaterThanOrEqual(r[0])
          expect(s.size[k]).toBeLessThanOrEqual(r[1])
        }
      }
    }
  })

  it('newItem names and sizes from the spec', () => {
    const i = newItem('shed', 'i1', 1, { x: 1, z: 2 })
    expect(i).toMatchObject({ id: 'i1', name: 'Shed 1', kind: 'item', type: 'shed', rotation: 0, width: 2.4, depth: 1.8, height: 2.3 })
    expect(i.position).toEqual({ x: 1, z: 2 })
  })

  it('itemAlong at 90° points along −z (as the M4 bench)', () => {
    const a = itemAlong({ ...newItem('bench', 'i1', 1, O), rotation: 90 })
    expect(a.x).toBeCloseTo(0)
    expect(a.z).toBeCloseTo(-1)
  })

  it('itemCorners spans width × 0.6 around the centre of a bench (the M4 cases)', () => {
    const c = itemCorners({ ...newItem('bench', 'i1', 1, { x: 2, z: 3 }), width: 2 })
    expect(c.map((p) => p.x).sort()).toEqual([1, 1, 3, 3])
    expect(Math.min(...c.map((p) => p.z))).toBeCloseTo(2.7)
    // Turned 90°: the width runs along z, in the same corner order as the M4 benchCorners.
    const got = itemCorners({ ...newItem('bench', 'i1', 1, O), width: 2, rotation: 90 })
    const want = [
      { x: -0.3, z: 1 },
      { x: -0.3, z: -1 },
      { x: 0.3, z: -1 },
      { x: 0.3, z: 1 }
    ]
    want.forEach((p, k) => {
      expect(got[k].x).toBeCloseTo(p.x)
      expect(got[k].z).toBeCloseTo(p.z)
    })
  })

  it('solidFootprints: table is its corners, pergola 4 posts, parasol a pole', () => {
    const t = newItem('table', 'i1', 1, { x: 1, z: 1 })
    expect(solidFootprints(t)).toEqual([itemCorners(t)])
    const p = newItem('pergola', 'i2', 1, O)
    const posts = solidFootprints(p)
    expect(posts).toHaveLength(4)
    const outer = itemCorners(p)
    posts.forEach((sq, k) => {
      const xs = sq.map((q) => q.x)
      const zs = sq.map((q) => q.z)
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.12)
      expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.12)
      const hit = sq.some((q) => Math.abs(q.x - outer[k].x) < 1e-9 && Math.abs(q.z - outer[k].z) < 1e-9)
      expect(hit).toBe(true)
    })
    const para = solidFootprints(newItem('parasol', 'i3', 1, { x: 4, z: 5 }))
    expect(para).toHaveLength(1)
    const xs = para[0].map((q) => q.x)
    const zs = para[0].map((q) => q.z)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.3)
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(4)
    expect((Math.max(...zs) + Math.min(...zs)) / 2).toBeCloseTo(5)
  })

  it('overallFootprint of a parasol is a 16-gon of radius 1.35', () => {
    const c = { x: 2, z: -1 }
    const f = overallFootprint(newItem('parasol', 'i1', 1, c))
    expect(f).toHaveLength(16)
    for (const p of f) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeCloseTo(1.35)
    const t = newItem('table', 'i2', 1, O)
    expect(overallFootprint(t)).toEqual(itemCorners(t))
  })

  it('supportPoints per standing type', () => {
    // The M4 bench legs: inset 0.1 along and 0.05 across.
    const legs = supportPoints(newItem('bench', 'i1', 1, O))
    const want = [
      { x: -0.65, z: -0.25 },
      { x: 0.65, z: -0.25 },
      { x: 0.65, z: 0.25 },
      { x: -0.65, z: 0.25 }
    ]
    want.forEach((p, k) => {
      expect(legs[k].x).toBeCloseTo(p.x)
      expect(legs[k].z).toBeCloseTo(p.z)
    })
    const shed = newItem('shed', 'i2', 1, O)
    const sp = supportPoints(shed)
    expect(sp).toHaveLength(5)
    expect(sp.slice(0, 4)).toEqual(itemCorners(shed))
    expect(sp[4]).toEqual(O)
    const pergola = newItem('pergola', 'i3', 1, O)
    const pp = supportPoints(pergola)
    expect(pp).toHaveLength(4)
    expect(Math.max(...pp.map((q) => q.x))).toBeCloseTo(1.5 - 0.06)
    expect(supportPoints(newItem('parasol', 'i4', 1, { x: 3, z: 4 }))).toEqual([{ x: 3, z: 4 }])
  })
})
