import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { newArea } from '../areas/areas'
import type { Point } from '../plot/geometry'
import { box } from '../walk/fixtures'
import { bandedSides, bedRim, deckLifts } from './areaMesh'
import { mitredInset } from '../plot/geometry'

const B = box(0, 0, 2, 1)
/** An L, with an inner corner at (1, 1). */
const L: Point[] = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 1 }, { x: 1, z: 1 }, { x: 1, z: 2 }, { x: 0, z: 2 }]

type V = [number, number, number]
const triangles = (g: BufferGeometry): V[][] => {
  const p = g.getAttribute('position')
  const v = Array.from({ length: p.count }, (_, i): V => [p.getX(i), p.getY(i), p.getZ(i)])
  return Array.from({ length: p.count / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3))
}
const normal = ([a, b, c]: V[]): V => {
  const u = b.map((k, i) => k - a[i])
  const w = c.map((k, i) => k - a[i])
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
}
const areaOf = (t: V[]) => Math.hypot(...normal(t)) / 2
const total = (ts: V[][]) => ts.reduce((s, t) => s + areaOf(t), 0)

describe('mitredInset', () => {
  it('insets outer and inner corners by the thickness, in either winding', () => {
    for (const poly of [L, [...L].reverse()]) {
      const inset = mitredInset(poly, 0.1)
      const at = (p: Point) => inset[poly.indexOf(p)]
      expect(at(L[0]).x).toBeCloseTo(0.1, 9)
      expect(at(L[0]).z).toBeCloseTo(0.1, 9)
      expect(at(L[3]).x).toBeCloseTo(0.9, 9)
      expect(at(L[3]).z).toBeCloseTo(0.9, 9)
    }
  })

  it('keeps the inset of a very sharp corner short', () => {
    const spike: Point[] = [{ x: 0, z: 0 }, { x: 10, z: 0.1 }, { x: 10, z: -0.1 }]
    const [p] = mitredInset(spike, 0.1)
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(0.3 + 1e-9)
  })
})

describe('bandedSides', () => {
  it('covers the whole side down to sloping ground, facing outwards', () => {
    // The ground falls from 0 at x = 0 to -1 at x = 2; the top is at 0.5.
    const g = bandedSides(B, 0.5, (p) => -p.x / 2, 0.2)
    const ts = triangles(g)
    // Long sides: 2 m x average 1 m, twice; ends: 1 x 0.5 and 1 x 1.5.
    expect(total(ts)).toBeCloseTo(2 + 2 + 0.5 + 1.5, 5)
    for (const t of ts) {
      for (const [x, y] of t) {
        expect(y).toBeLessThanOrEqual(0.5 + 1e-6)
        expect(y).toBeGreaterThanOrEqual(-x / 2 - 1e-6)
      }
      const n = normal(t)
      const c = [0, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3)
      expect(n[0] * (c[0] - 1) + n[2] * (c[1] - 0.5)).toBeGreaterThan(0)
      expect(n[1]).toBeCloseTo(0, 6)
    }
    expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count)
  })
})

describe('bedRim', () => {
  it('is a level ring facing up, with inner faces down to the soil', () => {
    const ts = triangles(bedRim(L, 0.4, 0.35, 0.1))
    const top = ts.filter((t) => t.every((v) => Math.abs(v[1] - 0.4) < 1e-6))
    // The ring round the L: its 3 m² less the inset L, 1.8 x 0.8 + 0.8 x 1.
    expect(total(top)).toBeCloseTo(3 - (1.8 * 0.8 + 0.8 * 1), 5)
    for (const t of top) expect(normal(t)[1]).toBeGreaterThan(0)
    const inner = ts.filter((t) => !top.includes(t))
    expect(inner.length).toBe(12)
    expect(Math.min(...inner.flat().map((v) => v[1]))).toBeCloseTo(0.35, 6)
  })
})

it('deckLifts stacks overlapping decks of the same height in drawing order, and nothing else', () => {
  const deck = (id: string, o: Point[]) => newArea('decking', id, 1, o)
  const areas = [deck('a', box(0, 0, 2, 2)), deck('b', box(1, 1, 3, 3)), deck('c', box(2, 2, 4, 4)), deck('d', box(-3, 0, -1, 1)), newArea('path', 'e', 1, B)]
  const lifts = deckLifts(areas, () => 0.1)
  expect([...lifts.values()].map((v) => Math.round(v * 1000))).toEqual([0, 2, 4, 0])
  expect(deckLifts(areas, (a) => (a.id === 'b' ? 0.5 : 0.1)).get('b')).toBe(0)
})
