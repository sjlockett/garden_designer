import type { Point } from '../plot/geometry'
import type { GardenObject } from '../objects/types'
import type { Area } from '../areas/types'
import type { Line } from '../lines/types'
import type { Pond } from '../ponds/types'

export type GroundType = 'lawn' | 'gravel' | 'soil' | 'paving'

export type ExistingGround = { atHouse: number; fall: number }
export type StepFlight = { id: string; edgeIndex: number; offset: number; width: number }
export type Terrace = {
  id: string
  name: string
  outline: Point[]
  height: number
  surface: GroundType
  flights: StepFlight[]
}
export type Opening = {
  id: string
  kind: 'door' | 'window'
  offset: number
  width: number
  height: number
  sill: number
}
export type House = {
  edgeIndex: number
  offset: number
  width: number
  depth: number
  height: number
  openings: Opening[]
}
export type Design = {
  boundary: Point[]
  groundType: GroundType
  existing: ExistingGround
  terraces: Terrace[]
  house: House
  /** Beds, paths, gravel and decking, in drawing order: later ones are drawn on top. */
  areas: Area[]
  ponds: Pond[]
  /** Fences, garden walls and hedges. */
  lines: Line[]
  objects: GardenObject[]
}
/** Everything in a design but the areas, ponds, lines and objects: what ground, walls, steps and the house are built from. */
export type Terrain = Omit<Design, 'areas' | 'ponds' | 'lines' | 'objects'>
/** Everything that things stand on: the terrain, the areas drawn on it and the ponds dug into it. */
export type Ground = Omit<Design, 'lines' | 'objects'>
