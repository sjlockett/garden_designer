import type { BufferGeometry } from 'three'
import { expect, it } from 'vitest'
import { birch, hosta, lavender, treeFern } from './models'

it.each<[string, () => BufferGeometry, number, number, number]>([
  ['birch', birch, 5, 7, 24_000],
  ['lavender', lavender, 0.45, 0.7, 12_000],
  ['hosta', hosta, 0.4, 0.7, 12_000],
  ['tree fern', treeFern, 2, 3, 30_000]
])('the %s stands on the ground at its real height, within its triangle budget', (_, make, low, high, budget) => {
  const g = make()
  const { min, max } = g.boundingBox!
  expect(min.y).toBeGreaterThan(-0.12)
  expect(max.y).toBeGreaterThan(low)
  expect(max.y).toBeLessThan(high)
  expect(g.getAttribute('position').count / 3).toBeLessThan(budget)
  for (const name of ['position', 'normal', 'color']) expect((g.getAttribute(name).array as Float32Array).every(Number.isFinite)).toBe(true)
  expect([...g.getAttribute('position').array]).toEqual([...make().getAttribute('position').array])
})
