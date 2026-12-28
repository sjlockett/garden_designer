import { describe, expect, it } from 'vitest'
import { PLANT_LIMITS } from '../../objects/plant'
import { SPECIES, SPECIES_IDS } from '../../objects/species'
import type { Detail } from './builder'
import { MODELS, plantGeometry, triangles } from './index'

/** The most triangles a model may have at each level of detail. */
const BUDGET = [32_000, 9_500, 1_700]

it('there are 57 plants, each at a size the app allows', () => {
  expect(SPECIES_IDS).toHaveLength(57)
  expect(Object.keys(MODELS).sort()).toEqual([...SPECIES_IDS].sort())
  for (const id of SPECIES_IDS) {
    expect(SPECIES[id].height).toBeLessThan(PLANT_LIMITS.height[1])
    // The proportions a new plant is drawn in are close to the model's own.
    const stretch = SPECIES[id].height / SPECIES[id].spread / (MODELS[id].height / MODELS[id].spread)
    expect(Math.abs(Math.log(stretch)), id).toBeLessThan(0.2)
  }
})

describe.each(SPECIES_IDS)('the %s', (species) => {
  const { height, spread, make } = MODELS[species]
  it.each<Detail>([0, 1, 2])('at detail %i stands on the ground at its stated size, within its budget', (detail) => {
    const g = plantGeometry(species, detail)
    const { min, max } = g.boundingBox!
    /** Across, against what it should be: a flat plant is thin from front to back. */
    const across = (max.x - min.x + (max.z - min.z)) / (spread * (1 + (SPECIES[species].flat ?? 1)))
    const size = [across.toFixed(2), (max.y / height).toFixed(2), triangles(g)]
    expect(min.y / height, `${size}`).toBeGreaterThan(-0.12)
    expect(Math.abs(max.y / height - 1), `${size}`).toBeLessThan(0.12)
    expect(Math.abs(across - 1), `${size}`).toBeLessThan(0.15)
    expect(triangles(g)).toBeLessThan(BUDGET[detail])
    for (const name of ['position', 'normal', 'color']) expect((g.getAttribute(name).array as Float32Array).every(Number.isFinite)).toBe(true)
    // The same every time.
    expect(make(detail).getAttribute('position').array).toEqual(g.getAttribute('position').array)
  })
})
