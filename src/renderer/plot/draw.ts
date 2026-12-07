import { isSimplePolygon, type Point } from './geometry'

/** In-progress outline while the user clicks points. Pure and immutable. */
export type DrawState = { points: Point[] }

/** Why an attempt to close the outline failed. */
export type DrawError = 'too-few-points' | 'invalid-shape'

export type AddPointResult = { state: DrawState; closed: Point[] | null; error: DrawError | null }

/** Clicking within this distance (m) of the first point closes the outline. */
export const CLOSE_RADIUS = 0.3

export function startDraw(): DrawState {
  return { points: [] }
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.z - b.z) < 1e-9
}

function nearFirst(state: DrawState, p: Point, closeRadius: number): boolean {
  const first = state.points[0]
  return first !== undefined && Math.hypot(p.x - first.x, p.z - first.z) <= closeRadius
}

/** True when clicking p would close the outline (3+ points and p is on the first point). */
export function isNearFirst(state: DrawState, p: Point, closeRadius = CLOSE_RADIUS): boolean {
  return state.points.length >= 3 && nearFirst(state, p, closeRadius)
}

export function closeError(state: DrawState): DrawError | null {
  if (state.points.length < 3) return 'too-few-points'
  return isSimplePolygon(state.points) ? null : 'invalid-shape'
}

export function addPoint(state: DrawState, p: Point, closeRadius = CLOSE_RADIUS): AddPointResult {
  if (state.points.length >= 2 && nearFirst(state, p, closeRadius)) {
    const error = closeError(state)
    return { state, closed: error ? null : tryClose(state), error }
  }
  const last = state.points.at(-1)
  if (last && samePoint(last, p)) return { state, closed: null, error: null }
  return { state: { points: [...state.points, { ...p }] }, closed: null, error: null }
}

export function removeLastPoint(state: DrawState): DrawState {
  return { points: state.points.slice(0, -1) }
}

export function tryClose(state: DrawState): Point[] | null {
  return isSimplePolygon(state.points) ? state.points.map((p) => ({ ...p })) : null
}
