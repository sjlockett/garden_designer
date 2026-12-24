import type { Point } from '../plot/geometry'

export type PlantForm = 'tree' | 'shrub' | 'perennial' | 'grass' | 'reeds' | 'lily'

export type Plant = { id: string; name: string; kind: 'plant'; form: PlantForm; position: Point; height: number; spread: number }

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
/** What place mode adds, and what the catalogue lists: a plant form or an item type. */
export type CatalogueId = PlantForm | ItemType
