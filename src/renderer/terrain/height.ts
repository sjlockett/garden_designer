import { edgeFrame, pointInPolygon, type Point } from '../plot/geometry'
import type { Terrain, Terrace } from './types'

/** Distance of p from the house edge line, measured along the inward normal. */
function inwardDistance(design: Terrain, p: Point): number {
  const { start, inward } = edgeFrame(design.boundary, design.house.edgeIndex)
  return (p.x - start.x) * inward.x + (p.z - start.z) * inward.z
}

/** Natural ground height: a plane falling away from the house edge (extended outside the plot). */
export function existingHeightAt(design: Terrain, p: Point): number {
  const { atHouse, fall } = design.existing
  const maxDistance = Math.max(...design.boundary.map((v) => inwardDistance(design, v)))
  if (!(maxDistance > 0)) return atHouse
  return atHouse - (fall * inwardDistance(design, p)) / maxDistance
}

/** The terrace containing p (highest wins on a shared edge), skipping `excludeId`. */
export function terraceAt(design: Terrain, p: Point, excludeId?: string): Terrace | null {
  let best: Terrace | null = null
  for (const t of design.terraces) {
    if (t.id === excludeId) continue
    if (pointInPolygon(p, t.outline) === 'outside') continue
    if (best === null || t.height > best.height) best = t
  }
  return best
}

export function heightAt(design: Terrain, p: Point, excludeId?: string): number {
  return terraceAt(design, p, excludeId)?.height ?? existingHeightAt(design, p)
}
