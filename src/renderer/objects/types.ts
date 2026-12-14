import type { Point } from '../plot/geometry'

export type Plant = { id: string; name: string; kind: 'plant'; position: Point; height: number; spread: number }
export type Bench = { id: string; name: string; kind: 'bench'; position: Point; rotation: number; length: number }
export type GardenObject = Plant | Bench
export type ObjectKind = GardenObject['kind']
