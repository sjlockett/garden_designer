import type { Point } from '../plot/geometry'
import { formatLength } from '../units/units'
import { ITEM_SPECS, newItem } from './items'
import { newPlant, PLANT_FORMS } from './plant'
import type { CatalogueId, GardenObject, ItemType, PlantForm } from './types'

export const CATALOGUE: { group: 'Plants' | 'Furniture' | 'Structures'; ids: CatalogueId[] }[] = [
  { group: 'Plants', ids: ['tree', 'shrub', 'perennial', 'grass'] },
  { group: 'Furniture', ids: ['bench', 'table', 'chair', 'lounger', 'parasol'] },
  { group: 'Structures', ids: ['shed', 'greenhouse', 'summerhouse', 'pergola'] },
]

export const isPlantForm = (id: CatalogueId): id is PlantForm => id in PLANT_FORMS

export function labelOf(id: CatalogueId): string {
  return isPlantForm(id) ? PLANT_FORMS[id].label : ITEM_SPECS[id as ItemType].label
}

export const catalogueIdOf = (o: GardenObject): CatalogueId => (o.kind === 'plant' ? o.form : o.type)

export function newObjectFor(id: CatalogueId, objectId: string, n: number, position: Point): GardenObject {
  return isPlantForm(id) ? newPlant(objectId, n, position, id) : newItem(id, objectId, n, position)
}

/** The default size, worded for a tooltip. */
export function sizeLabel(id: CatalogueId): string {
  if (isPlantForm(id)) {
    const { height, spread } = PLANT_FORMS[id]
    return `${formatLength(height)} tall, ${formatLength(spread)} across`
  }
  const { size, round } = ITEM_SPECS[id]
  if (round) return `${formatLength(size.width)} across`
  const { width: w, depth: d } = size
  return w >= 1 && d >= 1 ? `${w.toFixed(2)} × ${d.toFixed(2)} m` : `${formatLength(w)} × ${formatLength(d)}`
}
