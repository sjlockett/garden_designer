import { describe, expect, it } from 'vitest'
import { deriveEdges, flightFootprints, wallFootprints } from '../terrain/edges'
import { walkObstacles } from '../walk/obstacles'
import { FLIGHT, fixtureDesign, patio } from '../walk/fixtures'
import { benchLayout, plantBaseHeight } from './ground'
import { newBench } from './bench'
import { newPlant } from './plant'

describe('plantBaseHeight', () => {
  it('sits on a step tread', () => {
    const d = fixtureDesign([patio([FLIGHT])])
    const e = deriveEdges(d)
    const tread = e.flights[0].treads[0]
    expect(plantBaseHeight(d, e, newPlant('p', 1, tread.centre))).toBeCloseTo(tread.height, 9)
  })
})

describe('benchLayout', () => {
  it('stays level on a slope, seat 0.45 above its highest leg', () => {
    const d = fixtureDesign([])
    const e = deriveEdges(d)
    const l = benchLayout(d, e, { ...newBench('b1', 1, { x: 0, z: 2 }), rotation: 90 })
    expect(l.seatY).toBeCloseTo(Math.max(...l.legs.map((g) => g.groundY)) + 0.45)
    expect(new Set(l.legs.map((g) => g.groundY.toFixed(3))).size).toBeGreaterThan(1)
  })
})

describe('footprints', () => {
  it('wallFootprints matches the segments walkObstacles builds', () => {
    const d = fixtureDesign([patio([FLIGHT])])
    const e = deriveEdges(d)
    const quads = wallFootprints(d, e)
    expect(quads.length).toBeGreaterThan(2)
    const obs = walkObstacles(d, e).slice(4)
    // every quad's front and back edge is an obstacle segment
    const has = (a: { x: number; z: number }, b: { x: number; z: number }) =>
      obs.some((s) => Math.hypot(s.a.x - a.x, s.a.z - a.z) < 1e-9 && Math.hypot(s.b.x - b.x, s.b.z - b.z) < 1e-9)
    for (const q of quads) {
      expect(q).toHaveLength(4)
      expect(has(q[0], q[1])).toBe(true)
      expect(has(q[3], q[2])).toBe(true)
    }
    // the quads are 0.2 m thick towards the higher (lawn) side, on the patio's far edge z = -1
    const q = quads.find((r) => Math.abs(r[0].z + 1) < 1e-9 && Math.abs(r[1].z + 1) < 1e-9)!
    expect(Math.abs(q[3].z - q[0].z)).toBeCloseTo(0.2, 9)
  })

  it('flightFootprints gives one rectangle per tread and riser', () => {
    const e = deriveEdges(fixtureDesign([patio([FLIGHT])]))
    const f = e.flights[0]
    const rects = flightFootprints(e)
    expect(rects).toHaveLength(f.treads.length + (f.riser === null ? 0 : 1))
    for (const r of rects) expect(r).toHaveLength(4)
  })
})
