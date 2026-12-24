import { rectangle, type Point } from '../plot/geometry'
import { defaultOpenings } from '../house/house'
import type { Design, StepFlight, Terrace } from '../terrain/types'

/** Test fixtures shared by the walker tests: the same layout as terrain/edges.test.ts. */

export const box = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 }
]

export function terrace(id: string, outline: Point[], height: number, flights: StepFlight[] = []): Terrace {
  return { id, name: id, outline, height, surface: 'paving', flights }
}

/**
 * A patio box(-5, -4, 5, -1) at −0.15 along the house edge. Its far edge (index 2) runs x 5 → −5 along z = −1;
 * the ground beyond is at −0.375, so a 0.225 m wall stands on the patio side, at z −1.2 … −1.
 */
export const patio = (flights: StepFlight[] = []): Terrace => terrace('patio', box(-5, -4, 5, -1), -0.15, flights)

/** A flight on the patio's far edge spanning x 0.6 → −0.6. */
export const FLIGHT: StepFlight = { id: 'f1', edgeIndex: 2, offset: 4.4, width: 1.2 }

/** The 10 × 8 m plot (x −5…5, z −4…4) with the house on edge 0 (z = −4) and its door centred at x = 0. */
export function fixtureDesign(terraces: Terrace[], boundary: Point[] = rectangle(10, 8)): Design {
  return {
    boundary,
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0.6 },
    terraces,
    house: { edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5, openings: defaultOpenings(10) },
    areas: [],
    ponds: [],
    lines: [],
    objects: []
  }
}
