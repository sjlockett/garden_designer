import type { SpeciesId } from './species'
import type { Point } from '../plot/geometry'

export type PlantForm = 'tree' | 'shrub' | 'perennial' | 'grass' | 'reeds' | 'lily'

/**
 * `species` is set for a real plant, drawn with its own model; without it the plant is a generic one of its form.
 * `rotation` (degrees, as for an item) is only for flat plants, such as pleached trees: see `isFlat`.
 */
export type Plant = { id: string; name: string; kind: 'plant'; form: PlantForm; species?: SpeciesId; position: Point; height: number; spread: number; rotation?: number }

export type ItemType =
  | 'bench'
  | 'table'
  | 'chair'
  | 'lounger'
  | 'parasol'
  | 'shed'
  | 'greenhouse'
  | 'summerhouse'
  | 'pergola'
export type Item = {
  id: string
  name: string
  kind: 'item'
  type: ItemType
  position: Point
  rotation: number
  width: number
  depth: number
  height: number
}
export type GardenObject = Plant | Item
export type ObjectKind = GardenObject['kind']
/** What place mode adds, and what the catalogue lists: a generic plant form, a real plant or an item type. */
export type CatalogueId = PlantForm | SpeciesId | ItemType

export type { SpeciesId } from './species'
