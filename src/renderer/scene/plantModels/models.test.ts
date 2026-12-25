import { describe, expect, it } from 'vitest'
import { SPECIES_IDS } from '../../objects/species'
import type { Detail } from './builder'
import { MODELS, plantGeometry, triangles } from './index'

/** The most triangles a model may have at each level of detail. */
const BUDGET = [30_000, 6_000, 700]

describe.each(SPECIES_IDS)('the %s', (species) => {
  const { height, spread, make } = MODELS[species]
  it.each<Detail>([0, 1, 2])('at detail %i stands on the ground at its stated size, within its budget', (detail) => {
    const g = plantGeometry(species, detail)
    const { min, max } = g.boundingBox!
    const size = [((max.x - min.x + (max.z - min.z)) / 2 / spread).toFixed(2), (max.y / height).toFixed(2), triangles(g)]
    expect(min.y / height, `${size}`).toBeGreaterThan(-0.12)
    expect(Math.abs(max.y / height - 1), `${size}`).toBeLessThan(0.12)
    expect(Math.abs((max.x - min.x + (max.z - min.z)) / 2 / spread - 1), `${size}`).toBeLessThan(0.15)
    expect(triangles(g)).toBeLessThan(BUDGET[detail])
    for (const name of ['position', 'normal', 'color']) expect((g.getAttribute(name).array as Float32Array).every(Number.isFinite)).toBe(true)
    // The same every time.
    expect(make(detail).getAttribute('position').array).toEqual(g.getAttribute('position').array)
  })
})
