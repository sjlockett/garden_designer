import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { newLine, patchedLine } from '../lines/lines'
import { lineSegments } from '../lines/path'
import { linePieces } from '../lines/sections'
import type { Line } from '../lines/types'
import type { Point } from '../plot/geometry'
import { deriveEdges } from '../terrain/edges'
import { heightAt } from '../terrain/height'
import { fixtureDesign } from '../walk/fixtures'
import { lineGeometry } from './lineMesh'

const slope = fixtureDesign([])
const level = { ...slope, existing: { atHouse: 0, fall: 0 } }
const build = (line: Line, design = slope) => {
  const edges = deriveEdges(design)
  return lineGeometry(line, lineSegments(design.boundary, line).map((segment) => ({ segment, pieces: linePieces(design, edges, line, segment) })))
}
const box = (g: BufferGeometry) => {
  g.computeBoundingBox()
  return g.boundingBox!
}
const across: Point[] = [{ x: 0, z: -2 }, { x: 0, z: 2 }]
const fence = newLine('fence', 'l1', 1, across, false)
const all: Line[] = [fence, patchedLine(fence, { style: 'picket' })!, newLine('wall', 'l2', 1, across, false), newLine('hedge', 'l3', 1, across, false)]

describe('lineGeometry', () => {
  it('stands to its height on level ground and never past its thickness', () => {
    for (const line of all) {
      const { body, trim } = build(line, level)
      const half = line.type === 'hedge' ? 0.3 : line.type === 'wall' ? 0.1 : 0.05
      for (const g of [body, trim]) {
        if (g === null) continue
        const b = box(g)
        expect(b.max.y).toBeLessThanOrEqual(line.height + 1e-6)
        expect(b.max.y).toBeGreaterThan(line.height * 0.9)
        if (g === body) expect(b.min.y).toBeCloseTo(0, 6)
        expect(Math.max(-b.min.x, b.max.x)).toBeLessThanOrEqual(half + 1e-6)
        expect(b.min.z).toBeGreaterThanOrEqual(-2 - 1e-6)
        expect(b.max.z).toBeLessThanOrEqual(2 + 1e-6)
      }
    }
  })

  it('reaches the ground all the way down a slope', () => {
    for (const line of all) {
      const { body } = build(line)
      const pos = body.getAttribute('position')
      const lowest = new Map<number, number>()
      for (let i = 0; i < pos.count; i++) {
        const k = Math.round(pos.getZ(i) * 2)
        lowest.set(k, Math.min(lowest.get(k) ?? Infinity, pos.getY(i)))
      }
      expect(lowest.has(-4) && lowest.has(4)).toBe(true)
      // Each half-metre along the line has something at or below the ground there (give or take the half-metre).
      for (const [k, y] of lowest) expect(y).toBeLessThanOrEqual(heightAt(slope, { x: 0, z: Math.max(-2, k / 2 - 0.25) }) + 1e-3)
    }
  })

  it('faces outwards: the top faces up', () => {
    for (const line of all) {
      const { body } = build(line, level)
      const pos = body.getAttribute('position')
      const normal = body.getAttribute('normal')
      for (let i = 0; i < pos.count; i++) if (normal.getY(i) < -0.5) expect.fail(`${line.type} has a face pointing down`)
      expect(pos.count).toBeGreaterThan(0)
    }
  })
})
