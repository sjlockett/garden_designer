import { describe, expect, it } from 'vitest'
import { deriveEdges, flightFootprints, wallFootprints } from '../terrain/edges'
import { walkObstacles } from '../walk/obstacles'
import { FLIGHT, fixtureDesign, patio } from '../walk/fixtures'
import { itemLayout, plantBaseHeight } from './ground'
import { itemParts } from '../scene/itemParts'
import { newItem, STRUCTURE_FLOOR } from './items'
import { newPlant } from './plant'

describe('plantBaseHeight', () => {
  it('sits on a step tread', () => {
    const d = fixtureDesign([patio([FLIGHT])])
    const e = deriveEdges(d)
    const tread = e.flights[0].treads[0]
    expect(plantBaseHeight(d, e, newPlant('p', 1, tread.centre))).toBeCloseTo(tread.height, 9)
  })
})

describe('itemLayout', () => {
  it('a bench stays level on a slope, its base at its highest leg', () => {
    const d = fixtureDesign([])
    const e = deriveEdges(d)
    const l = itemLayout(d, e, { ...newItem('bench', 'i1', 1, { x: 0, z: 2 }), rotation: 90 })
    expect(l.supports).toHaveLength(4)
    expect(l.baseY).toBeCloseTo(Math.max(...l.supports.map((g) => g.groundY)))
    expect(new Set(l.supports.map((g) => g.groundY.toFixed(3))).size).toBeGreaterThan(1)
  })

  it('shed on a slope: floor above highest support, plinth down to lowest', () => {
    const d = { ...fixtureDesign([]), existing: { atHouse: -0.15, fall: 3 } }
    const e = deriveEdges(d)
    const shed = { ...newItem('shed', 'i1', 1, { x: 0, z: 1 }), rotation: 20 }
    const l = itemLayout(d, e, shed)
    const grounds = l.supports.map((s) => s.groundY)
    const high = Math.max(...grounds)
    const low = Math.min(...grounds)
    expect(high - low).toBeGreaterThanOrEqual(0.3)
    expect(l.baseY).toBeCloseTo(high)
    const plinth = itemParts(shed, l).filter((p) => p.material === 'stone')
    expect(plinth).toHaveLength(1)
    // The plinth's top is the floor top.
    expect(plinth[0].position.y + plinth[0].scale.y / 2).toBeCloseTo(high + STRUCTURE_FLOOR)
    expect(plinth[0].position.y - plinth[0].scale.y / 2).toBeCloseTo(low)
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
