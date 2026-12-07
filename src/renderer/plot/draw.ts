import { isSimplePolygon, type Point } from './geometry'

/** In-progress outline while the user clicks points. Pure and immutable. */
export type DrawState = { points: Point[] }

export type AddPointResult = { state: DrawState; closed: Point[] | null }

/** Clicking within this distance (m) of the first point closes the outline. */
export const CLOSE_RADIUS = 0.3

export function startDraw(): DrawState {
  return { points: [] }
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.z - b.z) < 1e-9
}

export function isNearFirst(state: DrawState, p: Point, closeRadius = CLOSE_RADIUS): boolean {
  const first = state.points[0]
  return state.points.length >= 3 && Math.hypot(p.x - first.x, p.z - first.z) <= closeRadius
}

export function addPoint(state: DrawState, p: Point, closeRadius = CLOSE_RADIUS): AddPointResult {
  if (isNearFirst(state, p, closeRadius)) {
    return { state, closed: tryClose(state) }
  }
  const last = state.points.at(-1)
  if (last && samePoint(last, p)) return { state, closed: null }
  return { state: { points: [...state.points, { ...p }] }, closed: null }
}

export function removeLastPoint(state: DrawState): DrawState {
  return { points: state.points.slice(0, -1) }
}

export function tryClose(state: DrawState): Point[] | null {
  return isSimplePolygon(state.points) ? state.points.map((p) => ({ ...p })) : null
}
