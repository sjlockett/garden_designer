import { expect, it } from 'vitest'
import type { Detail } from './plantModels/builder'
import { chooseDetail, MIDDLE_BUDGET, NEAR_BUDGET, type Seen } from './plantDetail'

const seen = (px: number, was: Detail = 2, cost: [number, number] = [20_000, 4_000]): Seen => ({ px, was, cost })

it('gives larger plants on screen more detail, and those out of view the least', () => {
  expect(chooseDetail([seen(0), seen(500), seen(120), seen(30)])).toEqual([2, 0, 1, 2])
})

it('keeps a plant at its level near a limit, so it does not flicker', () => {
  expect(chooseDetail([seen(240, 0), seen(240, 1), seen(65, 1), seen(65, 2)])).toEqual([0, 1, 1, 2])
})

it('never spends more than the budgets, and spends them on the largest plants', () => {
  const plants = Array.from({ length: 2000 }, (_, i) => seen(300 + i))
  const chosen = chooseDetail(plants)
  expect(chosen.filter((d) => d === 0).length * 20_000).toBeLessThanOrEqual(NEAR_BUDGET)
  expect(chosen.filter((d) => d === 1).length * 4_000).toBeLessThanOrEqual(MIDDLE_BUDGET)
  expect(chosen[1999]).toBe(0)
  expect(chosen[0]).toBe(2)
})
