import { pointInPolygon, polygonsOverlap, polygonWithin, type Point } from '../plot/geometry'
import { flightFootprints, wallFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { benchCorners } from './bench'
import type { GardenObject } from './types'

export type Conflict = 'outside-plot' | 'wall' | 'flight' | 'bench' | 'plant'

const ORDER: Conflict[] = ['outside-plot', 'wall', 'flight', 'bench', 'plant']
const SEARCH_RADIUS = 5
const MIN_OFFSET = 0.5

const touches = (p: Point, poly: Point[]): boolean => pointInPolygon(p, poly) !== 'outside'

/** What stops `o` standing where it is; empty means it can stay. `ignoreId` skips the object being moved. */
export function conflicts(design: Design, edges: DerivedEdges, o: GardenObject, ignoreId?: string): Conflict[] {
  const found = new Set<Conflict>()
  const others = design.objects.filter((x) => x.id !== ignoreId)
  const walls = wallFootprints(design, edges)

  if (o.kind === 'plant') {
    if (pointInPolygon(o.position, design.boundary) !== 'inside') found.add('outside-plot')
    if (walls.some((w) => touches(o.position, w))) found.add('wall')
    if (others.some((x) => x.kind === 'bench' && touches(o.position, benchCorners(x)))) found.add('bench')
  } else {
    const corners = benchCorners(o)
    if (!polygonWithin(corners, design.boundary)) found.add('outside-plot')
    if (walls.some((w) => polygonsOverlap(corners, w))) found.add('wall')
    if (flightFootprints(edges).some((f) => polygonsOverlap(corners, f))) found.add('flight')
    if (others.some((x) => x.kind === 'bench' && polygonsOverlap(corners, benchCorners(x)))) found.add('bench')
    if (others.some((x) => x.kind === 'plant' && touches(x.position, corners))) found.add('plant')
  }
  return ORDER.filter((c) => found.has(c))
}

/** True when `after` adds no conflict that `before` did not already have. */
export function noWorse(before: Conflict[], after: Conflict[]): boolean {
  return after.every((c) => before.includes(c))
}

/** Ids of objects standing on a wall or step flight, e.g. after a terrace edit. */
export function objectsInTheWay(design: Design, edges: DerivedEdges): string[] {
  return design.objects
    .filter((o) => {
      const c = conflicts(design, edges, o, o.id)
      return c.includes('wall') || c.includes('flight')
    })
    .map((o) => o.id)
}

/** Objects that break the outside-plot rule alone, e.g. after the boundary changes. */
export function objectsOutside(boundary: Point[], objects: GardenObject[]): GardenObject[] {
  return objects.filter((o) =>
    o.kind === 'plant' ? pointInPolygon(o.position, boundary) !== 'inside' : !polygonWithin(benchCorners(o), boundary)
  )
}

export function conflictMessage(c: Conflict): string {
  switch (c) {
    case 'outside-plot':
      return 'That spot is outside the plot.'
    case 'wall':
      return 'That spot is on a retaining wall.'
    case 'flight':
      return 'That spot is on a flight of steps.'
    case 'bench':
      return 'That spot overlaps a bench.'
    case 'plant':
      return 'That spot is on a plant.'
  }
}

/** The nearest conflict-free spot for a copy of `o`: first (+d, +d), then grid spots by distance, within 5 m. */
export function duplicateSpot(design: Design, edges: DerivedEdges, o: GardenObject, snapStep: number): Point | null {
  const d = Math.max(snapStep, MIN_OFFSET)
  const free = (i: number, j: number): Point | null => {
    const position = { x: o.position.x + i * d, z: o.position.z + j * d }
    return conflicts(design, edges, { ...o, position }).length === 0 ? position : null
  }
  const first = free(1, 1)
  if (first !== null) return first
  const n = Math.floor(SEARCH_RADIUS / d + 1e-9)
  const grid: [number, number][] = []
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      if ((i === 0 && j === 0) || (i === 1 && j === 1)) continue
      if (Math.hypot(i, j) * d <= SEARCH_RADIUS + 1e-9) grid.push([i, j])
    }
  }
  grid.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))
  for (const [i, j] of grid) {
    const p = free(i, j)
    if (p !== null) return p
  }
  return null
}
