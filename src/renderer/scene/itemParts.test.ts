import { describe, expect, it } from 'vitest'
import { BENCH_SEAT, ITEM_SPECS, newItem } from '../objects/items'
import type { ItemType } from '../objects/types'
import { itemParts } from './itemParts'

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

  it('draws nothing yet for the other item types', () => {
    for (const t of Object.keys(ITEM_SPECS) as ItemType[]) {
      if (t === 'bench') continue
      expect(itemParts(newItem(t, 'i1', 1, { x: 0, z: 0 }), { baseY: 0, supports: [] })).toEqual([])
    }
  })
})
