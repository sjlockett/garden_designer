import type { Detail } from './plantModels/builder'

/** A plant at least this tall on screen (pixels) gets the full model, or the middle one. */
export const NEAR_PX = 260
export const MIDDLE_PX = 70
/** The most triangles spent on full and on middle models in one frame, however many plants are close. */
export const NEAR_BUDGET = 300_000
export const MIDDLE_BUDGET = 300_000
/** A plant keeps its level until it is this much smaller than the limit, so it doesn't flicker between two. */
const KEEP = 0.85

export type Seen = {
  /** Size on screen in pixels; 0 when out of view. */
  px: number
  /** Triangles in the full and the middle model. */
  cost: readonly [number, number]
  was: Detail
}

/** The level of detail to draw each plant at: the largest on screen first, until the budgets run out. */
export function chooseDetail(plants: readonly Seen[]): Detail[] {
  const out: Detail[] = plants.map(() => 2)
  const order = plants.map((_, i) => i).filter((i) => plants[i].px >= MIDDLE_PX * KEEP)
  order.sort((a, b) => plants[b].px - plants[a].px)
  let near = NEAR_BUDGET
  let middle = MIDDLE_BUDGET
  for (const i of order) {
    const { px, cost, was } = plants[i]
    if (px >= NEAR_PX * (was === 0 ? KEEP : 1) && cost[0] <= near) {
      out[i] = 0
      near -= cost[0]
    } else if (px >= MIDDLE_PX * (was < 2 ? KEEP : 1) && cost[1] <= middle) {
      out[i] = 1
      middle -= cost[1]
    }
  }
  return out
}
