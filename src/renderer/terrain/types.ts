import type { Point } from '../plot/geometry'
import type { GardenObject } from '../objects/types'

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
  objects: GardenObject[]
}
/** Everything in a design but the objects: what ground, walls, steps and the house are built from. */
export type Terrain = Omit<Design, 'objects'>
