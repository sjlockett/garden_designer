import { describe, expect, it } from 'vitest'
import { newPlant, plantBlocks } from './plant'

describe('plant', () => {
  it('plantBlocks from 0.6 m', () => {
    expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.59 })).toBe(false)
    expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.6 })).toBe(true)
  })
  it('newPlant defaults to a shrub', () => {
    expect(newPlant('p3', 3, { x: 1, z: 2 })).toEqual({
      id: 'p3', name: 'Shrub 3', kind: 'plant', form: 'shrub', position: { x: 1, z: 2 }, height: 1.2, spread: 1
    })
  })
  it('newPlant takes a form', () => {
    expect(newPlant('p1', 2, { x: 0, z: 0 }, 'grass')).toMatchObject({ name: 'Grass 2', form: 'grass', height: 0.8, spread: 0.6 })
    expect(newPlant('p1', 1, { x: 0, z: 0 }, 'perennial')).toMatchObject({ height: 0.6, spread: 0.5 })
  })
})
