import { EPS, edgeFrame, isSimplePolygon, polygonWithin, polygonsOverlap, type Point } from '../plot/geometry'
import type { Terrain, Terrace } from './types'

export type TerraceError = 'invalid-shape' | 'outside-plot' | 'overlaps'

export function terraceError(design: Terrain, outline: Point[], ignoreId?: string): TerraceError | null {
  if (!isSimplePolygon(outline)) return 'invalid-shape'
  if (!polygonWithin(outline, design.boundary)) return 'outside-plot'
  if (design.terraces.some((t) => t.id !== ignoreId && polygonsOverlap(outline, t.outline))) return 'overlaps'
  return null
}

/** Terraces that are no longer wholly inside the boundary. */
export function terracesOutside(boundary: Point[], terraces: Terrace[]): Terrace[] {
  return terraces.filter((t) => !polygonWithin(t.outline, boundary))
}

/** True if an edge of the outline lies along boundary edge `edgeIndex` (overlapping it by some length). */
function touchesEdge(boundary: Point[], edgeIndex: number, outline: Point[]): boolean {
  const { start, dir, length, inward } = edgeFrame(boundary, edgeIndex)
  const along = (p: Point): number => (p.x - start.x) * dir.x + (p.z - start.z) * dir.z
  const off = (p: Point): number => (p.x - start.x) * inward.x + (p.z - start.z) * inward.z
  return outline.some((a, i) => {
    const b = outline[(i + 1) % outline.length]
    if (Math.abs(off(a)) > EPS || Math.abs(off(b)) > EPS) return false
    const lo = Math.max(0, Math.min(along(a), along(b)))
    const hi = Math.min(length, Math.max(along(a), along(b)))
    return hi - lo > EPS
  })
}

export function newTerrace(design: Terrain, outline: Point[], id: string): Terrace {
  const edge = design.house.edgeIndex
  const touchesHouse = touchesEdge(design.boundary, edge, outline)
  const patioTaken = design.terraces.some((t) => touchesEdge(design.boundary, edge, t.outline))
  const taken = new Set(design.terraces.map((t) => t.name))
  let n = 1
  while (taken.has(`Terrace ${n}`)) n++
  return {
    id,
    name: touchesHouse && !patioTaken ? 'Patio' : `Terrace ${n}`,
    outline,
    height: -0.15,
    surface: 'paving',
    flights: []
  }
}
