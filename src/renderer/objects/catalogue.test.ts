import { describe, expect, it } from 'vitest'
import { CATALOGUE, catalogueDragType, catalogueIdFromTypes, catalogueIdOf, labelOf, newObjectFor, sizeLabel } from './catalogue'
import { SPECIES_IDS } from './species'
import type { CatalogueId } from './types'

const P = { x: 1, z: 2 }
const ALL: CatalogueId[] = ['tree', 'shrub', 'perennial', 'grass', 'bench', 'table', 'chair', 'lounger', 'parasol', 'shed', 'greenhouse', 'summerhouse', 'pergola', 'reeds', 'lily']

describe('catalogue', () => {
  it('CATALOGUE lists all 15 plain ids once, in order', () => {
    expect(CATALOGUE.map((g) => g.group)).toEqual(['Plants', 'Furniture', 'Structures', 'Water'])
    expect(CATALOGUE.flatMap((g) => g.ids)).toEqual(ALL)
  })
  it('newObjectFor makes a tree plant', () => {
    expect(newObjectFor('tree', 'p1', 1, P)).toEqual({ id: 'p1', name: 'Tree 1', kind: 'plant', form: 'tree', position: P, height: 5, spread: 3 })
  })
  it('newObjectFor makes a real plant at its usual size, following the rules of its form', () => {
    expect(newObjectFor('tree-fern', 'p1', 3, P)).toEqual({ id: 'p1', name: 'Tree fern 3', kind: 'plant', form: 'tree', species: 'tree-fern', position: P, height: 2.2, spread: 3 })
  })
  it('newObjectFor makes a numbered pergola', () => {
    expect(newObjectFor('pergola', 'i1', 2, P)).toMatchObject({ kind: 'item', type: 'pergola', name: 'Pergola 2' })
  })
  it('catalogueIdOf round-trips every id', () => {
    for (const id of [...ALL, ...SPECIES_IDS]) expect(catalogueIdOf(newObjectFor(id, 'x', 1, P))).toBe(id)
  })
  it('labelOf and sizeLabel', () => {
    expect(labelOf('shrub')).toBe('Shrub')
    expect(labelOf('shed')).toBe('Shed')
    expect(sizeLabel('shrub')).toBe('1.20 m tall, 1.00 m across')
    expect(sizeLabel('parasol')).toBe('2.70 m across')
    expect(sizeLabel('shed')).toBe('2.40 × 1.80 m')
    expect(sizeLabel('chair')).toBe('0.50 × 0.55 m')
  })
})

describe('catalogue drag types', () => {
  it('catalogueIdFromTypes finds the id among other types and ignores unknown ones', () => {
    expect(catalogueDragType('shed')).toBe('application/x-garden-shed')
    expect(catalogueIdFromTypes(['text/plain', 'application/x-garden-shed'])).toBe('shed')
    expect(catalogueIdFromTypes(['text/plain', 'application/x-garden-dragon'])).toBeNull()
    expect(catalogueIdFromTypes(['application/x-garden-male-fern'])).toBe('male-fern')
    expect(catalogueIdFromTypes([])).toBeNull()
  })
})
