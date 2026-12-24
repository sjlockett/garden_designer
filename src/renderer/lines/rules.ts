import { bounds, pointInPolygon, polygonsOverlap, polygonWithin, type Point } from '../plot/geometry'
import { solidFootprints } from '../objects/items'
import type { GardenObject } from '../objects/types'
import { flightFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { overWater } from '../ponds/shape'
import { lineThickness, segmentCount, validPoints } from './lines'
import { lineSegments, lineShapesFor, segmentQuad } from './path'
import type { Line } from './types'

/** In the order they are reported. */
export type LineConflict = 'invalid-shape' | 'outside-plot' | 'flight' | 'pond' | 'object'

const quadsOf = (boundary: Point[], line: Line): Point[][] =>
  lineSegments(boundary, line).map((g) => segmentQuad(g, lineThickness(line)))

/** True when every segment, as drawn, is inside or on the boundary. */
function insidePlot(boundary: Point[], line: Line): boolean {
  return Array.from({ length: segmentCount(line) }, (_, i) => [line.points[i], line.points[(i + 1) % line.points.length]]).every((s) =>
    polygonWithin(s, boundary)
  )
}

/** The first item a line would go through, or plant whose centre it would cover. */
function objectInLine(objects: GardenObject[], quads: Point[][]): GardenObject | undefined {
  const boxes = quads.map(bounds)
  return objects.find((o) => {
    const { x, z } = o.position
    const r = o.kind === 'item' ? Math.hypot(o.width, o.depth) / 2 : 1e-6
    const solids = (): Point[][] => (o.kind === 'item' ? solidFootprints(o) : [])
    return quads.some((q, i) => {
      const b = boxes[i]
      if (x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ) return false
      return o.kind === 'plant' ? pointInPolygon(o.position, q) !== 'outside' : solids().some((f) => polygonsOverlap(f, q))
    })
  })
}

/** What stops a line standing where it is; empty means it can. */
export function lineConflicts(design: Design, edges: DerivedEdges, line: Line): LineConflict[] {
  if (!validPoints(line.points, line.closed)) return ['invalid-shape']
  const found: LineConflict[] = []
  if (!insidePlot(design.boundary, line)) found.push('outside-plot')
  const quads = quadsOf(design.boundary, line)
  if (flightFootprints(edges).some((f) => quads.some((q) => polygonsOverlap(q, f)))) found.push('flight')
  if (quads.some((q) => overWater(design, q))) found.push('pond')
  if (objectInLine(design.objects, quads) !== undefined) found.push('object')
  return found
}

export function lineConflictMessage(design: Design, line: Line, c: LineConflict): string {
  switch (c) {
    case 'invalid-shape':
      return 'That line is not a valid shape.'
    case 'outside-plot':
      return 'That line goes outside the plot.'
    case 'flight':
      return 'That line crosses a flight of steps.'
    case 'pond':
      return 'That line goes over a pond or its edging.'
    case 'object':
      return `That line would go through ${objectInLine(design.objects, quadsOf(design.boundary, line))?.name ?? 'an object'}.`
  }
}

/** Ids of the lines standing on steps or over water, e.g. after steps are added under them or a deck is removed. */
export function linesInTheWay(design: Pick<Design, 'lines' | 'boundary' | 'areas' | 'ponds'>, edges: DerivedEdges): string[] {
  const flights = flightFootprints(edges)
  if (flights.length === 0 && design.ponds.length === 0) return []
  const hit = lineShapesFor(design).filter((s) => flights.some((f) => polygonsOverlap(s.poly, f)) || overWater(design, s.poly))
  return [...new Set(hit.map((s) => s.line.id))]
}

/** Lines that are no longer wholly inside the boundary. */
export function linesOutside(boundary: Point[], lines: Line[]): Line[] {
  return lines.filter((l) => !insidePlot(boundary, l))
}
