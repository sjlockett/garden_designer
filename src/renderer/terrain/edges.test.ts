import { describe, expect, it } from 'vitest'
import { rectangle, type Point } from '../plot/geometry'
import { deriveEdges, type WallRun } from './edges'
import type { Design, StepFlight, Terrace } from './types'

const box = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 }
]

// Patio edges: 0 = house edge (z = −4), 1 = x = 5, 2 = far edge (z = −1, runs x 5 → −5), 3 = x = −5.
const HOUSE_EDGE = 0
const RIGHT_EDGE = 1
const FAR_EDGE = 2
const LEFT_EDGE = 3
// A terrace box(-5, -1, 5, 2): edge 0 runs x −5 → 5 along z = −1, shared with the patio's far edge.
const LOWER_SHARED_EDGE = 0

function terrace(id: string, outline: Point[], height: number, flights: StepFlight[] = []): Terrace {
  return { id, name: id, outline, height, surface: 'paving', flights }
}

function patio(height = -0.15, flights: StepFlight[] = []): Terrace {
  return terrace('patio', box(-5, -4, 5, -1), height, flights)
}

function design(terraces: Terrace[], fall = 0.6): Design {
  return {
    boundary: rectangle(10, 8),
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall },
    terraces,
    house: { edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5, openings: [] },
    areas: [],
    ponds: [],
    lines: [],
    objects: []
  }
}

function runsOn(walls: WallRun[], terraceId: string, edgeIndex: number): WallRun[] {
  return walls.filter((w) => w.terraceId === terraceId && w.edgeIndex === edgeIndex)
}

const flight = (edgeIndex: number, offset: number, width = 1.2): StepFlight => ({ id: 'f1', edgeIndex, offset, width })

describe('deriveEdges walls', () => {
  it('gives the far edge one run from the patio down to the ground', () => {
    const runs = runsOn(deriveEdges(design([patio()])).walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(1)
    expect(runs[0].lowerSide).toBe('outside')
    expect(runs[0].samples).toHaveLength(41)
    for (const s of runs[0].samples) {
      expect(s.p.z).toBeCloseTo(-1)
      expect(s.bottom).toBeCloseTo(-0.375)
      expect(s.top).toBeCloseTo(-0.15)
    }
  })

  it('puts no wall on the house edge', () => {
    expect(runsOn(deriveEdges(design([patio()])).walls, 'patio', HOUSE_EDGE)).toHaveLength(0)
  })

  it('puts no wall on the house edge even when the patio is well above the ground there', () => {
    expect(runsOn(deriveEdges(design([patio(0.3)])).walls, 'patio', HOUSE_EDGE)).toHaveLength(0)
  })

  it('walls the side edges only where the drop reaches 5 cm', () => {
    const walls = deriveEdges(design([patio()])).walls
    for (const edge of [RIGHT_EDGE, LEFT_EDGE]) {
      const runs = runsOn(walls, 'patio', edge)
      expect(runs).toHaveLength(1)
      const samples = runs[0].samples
      for (const s of samples) {
        expect(s.p.z + 4).toBeGreaterThan(0.667)
        expect(s.top - s.bottom).toBeGreaterThanOrEqual(0.05 - 1e-9)
        expect(s.top).toBeCloseTo(-0.15)
      }
      const zs = samples.map((s) => s.p.z).sort((a, b) => a - b)
      expect(zs[0]).toBeCloseTo(-3.25)
      const atFar = samples.find((s) => Math.abs(s.p.z + 1) < 1e-9)!
      expect(atFar.bottom).toBeCloseTo(-0.375)
      const bottoms = [...samples].sort((a, b) => a.p.z - b.p.z).map((s) => s.bottom)
      for (let i = 1; i < bottoms.length; i++) expect(bottoms[i]).toBeLessThan(bottoms[i - 1])
    }
  })

  it('walls a side edge right up to the house corner it only touches', () => {
    // Patio at −45 cm, ground level at −15 cm: a 30 cm drop at the house corner too.
    const walls = deriveEdges(design([patio(-0.45)], 0)).walls
    for (const edge of [RIGHT_EDGE, LEFT_EDGE]) {
      const runs = runsOn(walls, 'patio', edge)
      expect(runs).toHaveLength(1)
      const zs = runs[0].samples.map((s) => s.p.z)
      expect(Math.min(...zs)).toBeCloseTo(-4)
      expect(Math.max(...zs)).toBeCloseTo(-1)
    }
    expect(runsOn(walls, 'patio', HOUSE_EDGE)).toHaveLength(0)
  })

  it('marks the inside as lower for a sunken patio', () => {
    const runs = runsOn(deriveEdges(design([patio(-0.45)])).walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(1)
    expect(runs[0].lowerSide).toBe('inside')
    expect(runs[0].samples[0].bottom).toBeCloseTo(-0.45)
    expect(runs[0].samples[0].top).toBeCloseTo(-0.375)
  })

  it('marks the inside as lower when the ground rises away from the house', () => {
    const runs = runsOn(deriveEdges(design([patio()], -0.3)).walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(1)
    expect(runs[0].lowerSide).toBe('inside')
  })

  it('gives a shared edge one wall, belonging to the higher terrace', () => {
    const lower = terrace('lower', box(-5, -1, 5, 2), -0.6)
    const walls = deriveEdges(design([patio(), lower])).walls
    const onShared = walls.filter((w) => w.samples.some((s) => Math.abs(s.p.z + 1) < 1e-9 && Math.abs(s.p.x) < 4))
    expect(onShared).toHaveLength(1)
    expect(onShared[0].terraceId).toBe('patio')
    expect(onShared[0].edgeIndex).toBe(FAR_EDGE)
    expect(onShared[0].samples[0].bottom).toBeCloseTo(-0.6)
    expect(runsOn(walls, 'lower', LOWER_SHARED_EDGE)).toHaveLength(0)
  })
})

describe('deriveEdges flights', () => {
  it('builds a flight down from the patio and cuts the wall', () => {
    const { walls, flights } = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)])]))
    expect(flights).toHaveLength(1)
    const f = flights[0]
    expect(f).toMatchObject({ terraceId: 'patio', flightId: 'f1', drawn: true, hiddenReason: null, count: 2 })
    expect(f.rise).toBeCloseTo(0.1125)
    expect(f.drop).toBeCloseTo(0.225)
    expect(f.treads).toHaveLength(1)
    const t = f.treads[0]
    expect(t.centre.x).toBeCloseTo(0)
    expect(t.centre.z).toBeCloseTo(-0.85)
    expect(Math.abs(t.along.x)).toBeCloseTo(1)
    expect(t.along.z).toBeCloseTo(0)
    expect(t.width).toBeCloseTo(1.2)
    expect(t.depth).toBeCloseTo(0.3)
    expect(t.height).toBeCloseTo(-0.2625)
    expect(f.warnings).toEqual([])

    const runs = runsOn(walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(2)
    const xs = runs.flatMap((r) => r.samples.map((s) => s.p.x))
    expect(xs.some((x) => x > -0.6 + 1e-6 && x < 0.6 - 1e-6)).toBe(false)
    expect(xs.some((x) => Math.abs(x - 0.6) < 1e-9)).toBe(true)
    expect(xs.some((x) => Math.abs(x + 0.6) < 1e-9)).toBe(true)
  })

  it('fills the cut with a riser from the lower level up to the higher one', () => {
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)])])).flights[0]
    expect(f.riser).not.toBeNull()
    const r = f.riser!
    // Behind the wall line, on the higher (patio) side, as thick as a wall.
    expect(r.centre.x).toBeCloseTo(0)
    expect(r.centre.z).toBeCloseTo(-1.1)
    expect(Math.abs(r.along.x)).toBeCloseTo(1)
    expect(r.width).toBeCloseTo(1.2)
    expect(r.depth).toBeCloseTo(0.2)
    expect(r.bottom).toBeCloseTo(-0.375)
    expect(r.top).toBeCloseTo(-0.15)
  })

  it('gives a one-step flight a riser and no treads', () => {
    // Fall 0.3: the ground at the far edge is −26.25 cm, an 11.25 cm drop.
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)])], 0.3)).flights[0]
    expect(f.drawn).toBe(true)
    expect(f.count).toBe(1)
    expect(f.treads).toEqual([])
    expect(f.riser!.bottom).toBeCloseTo(-0.2625)
    expect(f.riser!.top).toBeCloseTo(-0.15)
    expect(f.riser!.width).toBeCloseTo(1.2)
  })

  it('puts the riser on the outside of a sunken terrace', () => {
    const f = deriveEdges(design([patio(-0.6, [flight(FAR_EDGE, 4.4)])])).flights[0]
    expect(f.riser!.centre.z).toBeCloseTo(-0.9)
    expect(f.riser!.bottom).toBeCloseTo(-0.6)
    expect(f.riser!.top).toBeCloseTo(-0.375)
  })

  it('cuts the higher terrace wall for a flight on the lower terrace of a shared edge', () => {
    const lower = terrace('lower', box(-5, -1, 5, 2), -0.6, [flight(LOWER_SHARED_EDGE, 4.4)])
    const { walls, flights } = deriveEdges(design([patio(), lower]))
    expect(flights[0].drawn).toBe(true)
    const runs = runsOn(walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(2)
    const xs = runs.flatMap((r) => r.samples.map((s) => s.p.x))
    expect(xs.some((x) => Math.abs(x) < 0.6 - 1e-6)).toBe(false)
    expect(xs.some((x) => Math.abs(x - 0.6) < 1e-9)).toBe(true)
    expect(xs.some((x) => Math.abs(x + 0.6) < 1e-9)).toBe(true)
  })

  it('leaves no wall inside partly overlapping flights on one edge', () => {
    const flights = [
      { id: 'a', edgeIndex: FAR_EDGE, offset: 1, width: 1 },
      { id: 'b', edgeIndex: FAR_EDGE, offset: 1.5, width: 1.5 }
    ]
    const runs = runsOn(deriveEdges(design([patio(-0.15, flights)])).walls, 'patio', FAR_EDGE)
    expect(runs).toHaveLength(2)
    // Edge runs from x = 5, so the flights cover distance 1..3, i.e. x 4..2.
    const xs = runs.flatMap((r) => r.samples.map((s) => s.p.x))
    expect(xs.some((x) => x > 2 + 1e-6 && x < 4 - 1e-6)).toBe(false)
    expect(xs.some((x) => Math.abs(x - 4) < 1e-9)).toBe(true)
    expect(xs.some((x) => Math.abs(x - 2) < 1e-9)).toBe(true)
  })

  it('clamps a flight past the end of the edge', () => {
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 20)])])).flights[0]
    expect(f.drawn).toBe(true)
    expect(f.treads[0].centre.x).toBeCloseTo(-4.4)
  })

  it('hides a flight where there is nothing to step down', () => {
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)])], 0)).flights[0]
    expect(f.drawn).toBe(false)
    expect(f.hiddenReason).toBe('drop-too-small')
    expect(f.treads).toEqual([])
    expect(f.riser).toBeNull()
  })

  it('hides a flight on a short edge and leaves the wall in place', () => {
    const small = terrace('small', box(-0.25, -1.5, 0.25, -1), -0.15, [flight(2, 0)])
    const { walls, flights } = deriveEdges(design([small]))
    expect(flights[0].drawn).toBe(false)
    expect(flights[0].hiddenReason).toBe('edge-too-short')
    expect(runsOn(walls, 'small', 2)).toHaveLength(1)
    expect(runsOn(walls, 'small', 2)[0].samples).toHaveLength(3)
  })

  it('warns when treads cross into another terrace', () => {
    const pond = terrace('Pond', box(0.3, -0.9, 3, 1), -1)
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)]), pond])).flights[0]
    expect(f.drawn).toBe(true)
    expect(f.warnings).toEqual([{ kind: 'into-terrace', name: 'Pond' }])
  })

  it('does not warn about the terrace the steps land on', () => {
    const lower = terrace('Lawn terrace', box(-5, -1, 5, 2), -0.6)
    const f = deriveEdges(design([patio(-0.15, [flight(FAR_EDGE, 4.4)]), lower])).flights[0]
    expect(f.count).toBe(3)
    expect(f.warnings).toEqual([])
  })

  it('warns when treads leave the plot', () => {
    const edgeTerrace = terrace('edge', box(-5, 3, 5, 3.9), 0.3, [flight(2, 4.4)])
    const f = deriveEdges(design([edgeTerrace])).flights[0]
    expect(f.drawn).toBe(true)
    expect(f.warnings).toEqual([{ kind: 'outside-plot' }])
  })
})
