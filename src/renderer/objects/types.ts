import type { Point } from '../plot/geometry'

export type Plant = { id: string; name: string; kind: 'plant'; position: Point; height: number; spread: number }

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
/** What place mode adds: a plant, or an item of a type. */
export type PlaceKind = 'plant' | ItemType
