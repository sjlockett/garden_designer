import type { Point } from '../plot/geometry'
import { formatLength } from '../units/units'
import { ITEM_SPECS, newItem } from './items'
import { newPlant, PLANT_FORMS } from './plant'
import { SPECIES, SPECIES_IDS } from './species'
import type { CatalogueId, GardenObject, ItemType, PlantForm, SpeciesId } from './types'

/** The panel's plain buttons. The real plants have their own list (see `species.ts`). */
export const CATALOGUE: { group: 'Plants' | 'Furniture' | 'Structures' | 'Water'; ids: CatalogueId[] }[] = [
  { group: 'Plants', ids: ['tree', 'shrub', 'perennial', 'grass'] },
  { group: 'Furniture', ids: ['bench', 'table', 'chair', 'lounger', 'parasol'] },
  { group: 'Structures', ids: ['shed', 'greenhouse', 'summerhouse', 'pergola'] },
  { group: 'Water', ids: ['reeds', 'lily'] },
]

const isPlantForm = (id: CatalogueId): id is PlantForm => id in PLANT_FORMS
export const isSpecies = (id: CatalogueId): id is SpeciesId => id in SPECIES
/** The plant details behind a catalogue id, or null for an item. */
const plantSpec = (id: CatalogueId) => (isPlantForm(id) ? PLANT_FORMS[id] : isSpecies(id) ? SPECIES[id] : null)
export const isPlant = (id: CatalogueId): id is PlantForm | SpeciesId => plantSpec(id) !== null

export function labelOf(id: CatalogueId): string {
  return plantSpec(id)?.label ?? ITEM_SPECS[id as ItemType].label
}

export const catalogueIdOf = (o: GardenObject): CatalogueId => (o.kind === 'plant' ? (o.species ?? o.form) : o.type)

export function newObjectFor(id: CatalogueId, objectId: string, n: number, position: Point): GardenObject {
  if (isSpecies(id)) {
    const { label, form, height, spread, flat } = SPECIES[id]
    return { id: objectId, name: `${label} ${n}`, kind: 'plant', form, species: id, position, height, spread, ...(flat === undefined ? {} : { rotation: 0 }) }
  }
  return isPlantForm(id) ? newPlant(objectId, n, position, id) : newItem(id, objectId, n, position)
}

/** The default size, worded for a tooltip. */
export function sizeLabel(id: CatalogueId): string {
  const plant = plantSpec(id)
  if (plant !== null) {
    const { height, spread } = plant
    return `${isSpecies(id) ? `${SPECIES[id].latin} · ` : ''}${formatLength(height)} tall, ${formatLength(spread)} across`
  }
  const { size, round } = ITEM_SPECS[id as ItemType]
  if (round) return `${formatLength(size.width)} across`
  const { width: w, depth: d } = size
  return `${w.toFixed(2)} × ${d.toFixed(2)} m`
}

const DRAG_PREFIX = 'application/x-garden-'

/** The drag data type that carries a catalogue id. In the type name because `dataTransfer` data can't be read during `dragover`. */
export const catalogueDragType = (id: CatalogueId): string => `${DRAG_PREFIX}${id}`

export function catalogueIdFromTypes(types: readonly string[]): CatalogueId | null {
  const all = [...CATALOGUE.flatMap((g) => g.ids), ...SPECIES_IDS]
  for (const t of types) {
    const id = all.find((i) => t === catalogueDragType(i))
    if (id !== undefined) return id
  }
  return null
}
