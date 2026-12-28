import { solidFootprints } from '../objects/items'
import { flatOutline, isFlat, PLANT_BLOCK_FRACTION, plantBlocks, plantCrownRadius } from '../objects/plant'
import { platformsFor } from '../areas/heights'
import { onDeck, pondShapesFor } from '../ponds/shape'
import { blockingQuads } from '../lines/path'
import { distanceToSegment, edgeFrame, type Point } from '../plot/geometry'
import { wallRunFootprints, type DerivedEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { walkGroundAt } from './ground'

/** A line the walker's body circle may not overlap. */
export type Segment = { a: Point; b: Point }

const PLANT_SIDES = 12

/** The tallest step on or off a deck, in metres. */
export const MAX_DECK_STEP = 0.25
/** Deck edges are checked in pieces about this long, each against the ground this far outside it. */
const DECK_PIECE = 0.25
const DECK_BESIDE = 0.05
/** A pond's edge is checked for decks over it in pieces about this long. */
const WATER_PIECE = 0.1

/** The walker's body radius, in metres. */
export const WALK_RADIUS = 0.25

/**
 * Everything that stops the walker: each plot boundary edge, and the outline of each retaining
 * wall's footprint (front face on the wall line, back face 0.2 m towards the higher side, and the
 * two end caps), the sides of each raised bed, the edges of a deck too high to step off, the edges of each pond where no deck covers them, the sides of each fence, garden wall and hedge that blocks, the sides of each item's solid footprints, and a 12-sided circle of 0.7 x crown radius for each plant 0.6 m or taller (the sides of a flat one). The house stands outside the plot, so the boundary already keeps the walker out.
 */
export function walkObstacles(design: Design, edges: DerivedEdges): Segment[] {
  const { boundary } = design
  const segments: Segment[] = boundary.map((a, i) => ({
    a,
    b: boundary[(i + 1) % boundary.length]
  }))

  for (const run of edges.walls) {
    const terrace = design.terraces.find((t) => t.id === run.terraceId)
    if (terrace === undefined) continue
    const quads = wallRunFootprints(run, terrace)
    if (quads.length === 0) continue
    for (const q of quads) segments.push({ a: q[0], b: q[1] }, { a: q[3], b: q[2] })
    const first = quads[0]
    const last = quads[quads.length - 1]
    segments.push({ a: first[0], b: first[3] }, { a: last[1], b: last[2] })
  }

  for (const { area, poly, top } of platformsFor(design, edges)) {
    if (area.type === 'decking') segments.push(...deckDrops(design, edges, poly, top))
    else for (let i = 0; i < poly.length; i++) segments.push({ a: poly[i], b: poly[(i + 1) % poly.length] })
  }

  for (const pond of pondShapesFor(design, edges)) if (!pond.flagged) segments.push(...waterEdges(design, pond.pond.outline))

  for (const q of blockingQuads(design)) for (let i = 0; i < q.length; i++) segments.push({ a: q[i], b: q[(i + 1) % q.length] })

  for (const o of design.objects) {
    if (o.kind === 'item') {
      for (const c of solidFootprints(o)) {
        for (let i = 0; i < c.length; i++) segments.push({ a: c[i], b: c[(i + 1) % c.length] })
      }
    } else if (plantBlocks(o) && isFlat(o)) {
      const c = flatOutline(o)
      c.forEach((a, i) => segments.push({ a, b: c[(i + 1) % c.length] }))
    } else if (plantBlocks(o)) {
      const r = plantCrownRadius(o) * PLANT_BLOCK_FRACTION
      const ring = Array.from({ length: PLANT_SIDES }, (_, i) => {
        const t = (i / PLANT_SIDES) * Math.PI * 2
        return {
          x: o.position.x + r * Math.cos(t),
          z: o.position.z + r * Math.sin(t)
        }
      })
      for (let i = 0; i < PLANT_SIDES; i++) segments.push({ a: ring[i], b: ring[(i + 1) % PLANT_SIDES] })
    }
  }
  return segments
}

/** The parts of a pond's edge that no deck covers. */
function waterEdges(design: Design, outline: Point[]): Segment[] {
  return piecesWhere(outline, WATER_PIECE, (p) => !onDeck(design, [p]))
}

/** The parts of a deck's edges whose drop to the finished ground beside them is too tall to step. */
function deckDrops(design: Design, edges: DerivedEdges, poly: Point[], top: number): Segment[] {
  return piecesWhere(poly, DECK_PIECE, (m, inward) => {
    const beside = { x: m.x - inward.x * DECK_BESIDE, z: m.z - inward.z * DECK_BESIDE }
    return top - walkGroundAt(design, edges, beside) > MAX_DECK_STEP
  })
}

/** The stretches of an outline's edges, checked in pieces about `size` long, whose middles `test` accepts. */
function piecesWhere(poly: Point[], size: number, test: (middle: Point, inward: Point) => boolean): Segment[] {
  const out: Segment[] = []
  for (let i = 0; i < poly.length; i++) {
    const { start, dir, length, inward } = edgeFrame(poly, i)
    const pieces = Math.max(1, Math.ceil(length / size))
    const at = (k: number): Point => ({ x: start.x + (dir.x * length * k) / pieces, z: start.z + (dir.z * length * k) / pieces })
    /** Start of the run of accepted pieces being gathered, or -1. */
    let from = -1
    for (let k = 0; k <= pieces; k++) {
      const accepted = k < pieces && test(at(k + 0.5), inward)
      if (accepted && from < 0) from = k
      if (!accepted && from >= 0) {
        out.push({ a: at(from), b: at(k) })
        from = -1
      }
    }
  }
  return out
}

/** Obstacle segments bucketed into square cells so a query only looks at its neighbourhood. */
export type ObstacleGrid = {
  /** Every segment that could lie within `reach` of p (each at most once); callers filter by true distance. */
  near(p: Point, reach: number): Segment[]
}

/** Each segment is listed in every cell its bounding box touches. */
export function obstacleGrid(segments: Segment[], cell = 1): ObstacleGrid {
  const cells = new Map<string, number[]>()
  const key = (i: number, j: number): string => i + ',' + j
  segments.forEach((s, n) => {
    const i0 = Math.floor(Math.min(s.a.x, s.b.x) / cell)
    const i1 = Math.floor(Math.max(s.a.x, s.b.x) / cell)
    const j0 = Math.floor(Math.min(s.a.z, s.b.z) / cell)
    const j1 = Math.floor(Math.max(s.a.z, s.b.z) / cell)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = key(i, j)
        const list = cells.get(k)
        if (list === undefined) cells.set(k, [n])
        else list.push(n)
      }
    }
  })
  return {
    near(p, reach) {
      const i0 = Math.floor((p.x - reach) / cell)
      const i1 = Math.floor((p.x + reach) / cell)
      const j0 = Math.floor((p.z - reach) / cell)
      const j1 = Math.floor((p.z + reach) / cell)
      const seen = new Set<number>()
      const found: Segment[] = []
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          for (const n of cells.get(key(i, j)) ?? []) {
            if (seen.has(n)) continue
            seen.add(n)
            found.push(segments[n])
          }
        }
      }
      return found
    }
  }
}

/** True when a body circle of `radius` at p would overlap any obstacle. */
export function overlaps(p: Point, obstacles: ObstacleGrid, radius = WALK_RADIUS): boolean {
  return obstacles.near(p, radius).some((s) => distanceToSegment(p, s.a, s.b) < radius - 1e-6)
}
