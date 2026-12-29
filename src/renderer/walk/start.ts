import { houseWall } from '../house/house'
import { onDeck } from '../ponds/shape'
import { blockingQuads } from '../lines/path'
import { solidFootprints } from '../objects/items'
import { flatOutline, isFlat, PLANT_BLOCK_FRACTION, plantBlocks, plantCrownRadius } from '../objects/plant'
import { bounds, pointInPolygon, type Point } from '../plot/geometry'
import type { Design } from '../terrain/types'
import { overlaps, type ObstacleGrid } from './obstacles'

const FIRST_TRY = 0.5
const LAST_TRY = 3
const TRY_STEP = 0.1
const GRID = 0.25

/** Obstacle segments are outlines, so a body wholly inside a raised bed, a pond, a line, an item or a wide plant touches none: test those directly. */
function insideObject(design: Design, p: Point): boolean {
  if (design.areas.some((a) => a.type === 'raised-bed' && pointInPolygon(p, a.outline) !== 'outside')) return true
  if (design.ponds.some((o) => pointInPolygon(p, o.outline) !== 'outside') && !onDeck(design, [p])) return true
  if (blockingQuads(design).some((q) => pointInPolygon(p, q) !== 'outside')) return true
  return design.objects.some((o) =>
    o.kind === 'item'
      ? solidFootprints(o).some((f) => pointInPolygon(p, f) !== 'outside')
      : plantBlocks(o) &&
        (isFlat(o)
          ? pointInPolygon(p, flatOutline(o)) !== 'outside'
          : Math.hypot(p.x - o.position.x, p.z - o.position.z) < plantCrownRadius(o) * PLANT_BLOCK_FRACTION)
  )
}

/**
 * Where walk mode starts: just outside the back door, facing straight into the garden. If a wall
 * crowds that spot, try further out along the same line; failing that, the free spot nearest the door.
 */
export function walkStart(design: Design, obstacles: ObstacleGrid): { position: Point; facing: Point } {
  const { boundary, house } = design
  const { left, along, outward } = houseWall(boundary, house)
  const facing = { x: -outward.x + 0, z: -outward.z + 0 }
  const door = house.openings.find((o) => o.kind === 'door')
  const d = door === undefined ? house.width / 2 : door.offset + door.width / 2
  const doorAt = { x: left.x + along.x * d, z: left.z + along.z * d }
  const out = (by: number): Point => ({
    x: doorAt.x + facing.x * by,
    z: doorAt.z + facing.z * by
  })
  const free = (p: Point): boolean =>
    pointInPolygon(p, boundary) === 'inside' && !overlaps(p, obstacles) && !insideObject(design, p)

  const tries = Math.round((LAST_TRY - FIRST_TRY) / TRY_STEP)
  for (let k = 0; k <= tries; k++) {
    const p = out(FIRST_TRY + k * TRY_STEP)
    if (free(p)) return { position: p, facing }
  }

  const b = bounds(boundary)
  let best: Point | null = null
  let bestDistance = Infinity
  for (let x = b.minX + GRID; x < b.maxX; x += GRID) {
    for (let z = b.minZ + GRID; z < b.maxZ; z += GRID) {
      const p = { x, z }
      const distance = Math.hypot(x - doorAt.x, z - doorAt.z)
      if (distance < bestDistance && free(p)) {
        best = p
        bestDistance = distance
      }
    }
  }
  return { position: best ?? out(FIRST_TRY), facing }
}
