import { describe, expect, it } from 'vitest'
import { rectangle, type Point } from '../plot/geometry'
import { existingHeightAt } from '../terrain/height'
import type { Design, Terrace } from '../terrain/types'
import { deriveEdges, wallHigherDir, type WallRun } from '../terrain/edges'
import { inwardNormal, pointInPolygon } from '../plot/geometry'
import { buildGroundGeometry, buildOutsideGeometry, buildWallGeometry } from './terrainMesh'

function patio(outline: Point[]): Terrace {
  return { id: 'patio', name: 'Patio', outline, height: -0.15, surface: 'paving', flights: [] }
}

function design(outline: Point[]): Design {
  return {
    boundary: rectangle(10, 8),
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0.6 },
    terraces: [patio(outline)],
    house: { edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5, openings: [] },
    areas: [],
    ponds: [],
    lines: [],
    objects: []
  }
}

function area(geo: ReturnType<typeof buildGroundGeometry>): { total: number; downward: number } {
  const pos = geo.getAttribute('position')
  const idx = geo.getIndex()
  const n = idx ? idx.count : pos.count
  const at = (k: number): number => (idx ? idx.getX(k) : k)
  let total = 0
  let downward = 0
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [at(t), at(t + 1), at(t + 2)]
    // Plan-view signed area: positive when the triangle faces up (+Y normal).
    const s =
      ((pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) -
        (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a))) /
      2
    total += Math.abs(s)
    if (s < 0) downward++
  }
  return { total, downward }
}

const interior: Point[] = [
  { x: -3, z: -2 },
  { x: 2, z: -2 },
  { x: 2, z: 1 },
  { x: -3, z: 1 }
]
const interiorSquare = interior.map((p) => ({ x: p.x, z: p.z }))

describe('buildGroundGeometry', () => {
  it('sets every vertex height to the existing ground height', () => {
    const d = design(interiorSquare)
    const geo = buildGroundGeometry(d)
    const pos = geo.getAttribute('position')
    expect(pos.count).toBeGreaterThan(0)
    for (let i = 0; i < pos.count; i++) {
      expect(Math.abs(pos.getY(i) - existingHeightAt(d, { x: pos.getX(i), z: pos.getZ(i) }))).toBeLessThan(1e-6)
    }
  })

  it('covers the plot area minus the terrace hole, facing up', () => {
    const { total, downward } = area(buildGroundGeometry(design(interiorSquare)))
    expect(total).toBeCloseTo(80 - 15, 6)
    expect(downward).toBe(0)
  })

  it('handles a terrace sharing an edge with the boundary', () => {
    const edge = rectangle(10, 8).slice(0, 2)
    const touching: Point[] = [edge[0], edge[1], { x: edge[1].x, z: edge[1].z + 3 }, { x: edge[0].x, z: edge[0].z + 3 }]
    const geo = buildGroundGeometry(design(touching))
    const { total } = area(geo)
    expect(Math.abs(total - 50)).toBeLessThan(1e-6)
  })
})

describe('buildWallGeometry', () => {
  const run: WallRun = {
    terraceId: 't',
    edgeIndex: 0,
    lowerSide: 'outside',
    samples: [
      { p: { x: 0, z: 0 }, bottom: -0.6, top: -0.15 },
      { p: { x: 1, z: 0 }, bottom: -0.5, top: -0.15 },
      { p: { x: 2, z: 0 }, bottom: -0.4, top: 0.1 }
    ]
  }

  it('spans from the lowest bottom to the highest top', () => {
    const pos = buildWallGeometry(run, { x: 0, z: 1 }).getAttribute('position')
    const ys = Array.from({ length: pos.count }, (_, i) => pos.getY(i))
    expect(Math.min(...ys)).toBeCloseTo(-0.6, 6)
    expect(Math.max(...ys)).toBeCloseTo(0.1, 6)
  })

  it('is 0.2 m thick on the given side only', () => {
    const pos = buildWallGeometry(run, { x: 0, z: 1 }).getAttribute('position')
    const zs = Array.from({ length: pos.count }, (_, i) => pos.getZ(i))
    expect(Math.min(...zs)).toBeCloseTo(0, 6)
    expect(Math.max(...zs)).toBeCloseTo(0.2, 6)
  })
})

describe('buildWallGeometry faces', () => {
  const box: Point[] = [
    { x: -5, z: -4 },
    { x: 5, z: -4 },
    { x: 5, z: -1.5 },
    { x: -5, z: -1.5 }
  ]
  const cases = [
    { name: 'rectangle order, outside lower', outline: box, height: -0.15 },
    { name: 'reversed order, outside lower', outline: [...box].reverse(), height: -0.15 },
    { name: 'rectangle order, inside lower', outline: box, height: -0.6 },
    { name: 'reversed order, inside lower', outline: [...box].reverse(), height: -0.6 }
  ]

  for (const c of cases) {
    it(`faces every side outwards (${c.name})`, () => {
      const d = { ...design(c.outline), terraces: [{ ...patio(c.outline), height: c.height }] }
      const runs = deriveEdges(d).walls
      expect(runs.length).toBeGreaterThan(0)
      const sides = new Set<string>()
      for (const run of runs) {
        const higherDir = wallHigherDir(run, d.terraces[0])
        const first = run.samples[0].p
        const last = run.samples[run.samples.length - 1].p
        const runDir = { x: last.x - first.x, z: last.z - first.z }
        const geo = buildWallGeometry(run, higherDir)
        const pos = geo.getAttribute('position')
        const nor = geo.getAttribute('normal')
        const v = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)]
        for (let i = 0; i < pos.count; i += 3) {
          const [a, b, cc] = [v(i), v(i + 1), v(i + 2)]
          // Winding normal (what FrontSide culls on), normalised.
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
          const w = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]]
          const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
          const len = Math.hypot(n[0], n[1], n[2])
          if (len < 1e-12) continue
          const [nx, ny, nz] = n.map((k) => k / len)
          const centre = { x: (a[0] + b[0] + cc[0]) / 3, z: (a[2] + b[2] + cc[2]) / 3 }
          const depth = (centre.x - first.x) * higherDir.x + (centre.z - first.z) * higherDir.z
          const intoHigher = nx * higherDir.x + nz * higherDir.z
          if (Math.abs(ny) > 0.5) {
            sides.add('top')
            expect(ny).toBeGreaterThan(0)
          } else if (Math.abs(intoHigher) > 0.99 && depth < 0.1) {
            sides.add('front')
            expect(intoHigher).toBeLessThan(0)
          } else if (Math.abs(intoHigher) > 0.99) {
            sides.add('back')
            expect(intoHigher).toBeGreaterThan(0)
          } else {
            sides.add('end')
            const along = (centre.x - first.x) * runDir.x + (centre.z - first.z) * runDir.z
            const outward = along < (runDir.x ** 2 + runDir.z ** 2) / 2 ? -1 : 1
            expect((nx * runDir.x + nz * runDir.z) * outward).toBeGreaterThan(0)
          }
          // The stored normals agree with the winding.
          for (const k of [i, i + 1, i + 2]) {
            expect(nor.getX(k) * nx + nor.getY(k) * ny + nor.getZ(k) * nz).toBeGreaterThan(0.99)
          }
        }
      }
      expect([...sides].sort()).toEqual(['back', 'end', 'front', 'top'])
    })
  }
})

describe('buildOutsideGeometry', () => {
  it('has no triangle inside the plot and covers the rest of the square', () => {
    const d = design(interiorSquare)
    const geo = buildOutsideGeometry(d)
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; i += 3) {
      const c = {
        x: (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
        z: (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
      }
      expect(pointInPolygon(c, d.boundary)).toBe('outside')
    }
    expect(Math.abs(area(geo).total - (200 * 200 - 80))).toBeLessThan(1e-3)
  })
})

describe('wallHigherDir', () => {
  const terrace = patio(interiorSquare)
  const base = { terraceId: 'patio', edgeIndex: 0, samples: [] }
  it('points into the terrace when the outside is lower', () => {
    const dir = wallHigherDir({ ...base, lowerSide: 'outside' }, terrace)
    expect(dir).toEqual(inwardNormal(terrace.outline, 0))
  })
  it('points out of the terrace when the inside is lower', () => {
    const dir = wallHigherDir({ ...base, lowerSide: 'inside' }, terrace)
    const inward = inwardNormal(terrace.outline, 0)
    expect(dir.x).toBeCloseTo(-inward.x, 9)
    expect(dir.z).toBeCloseTo(-inward.z, 9)
  })
})
