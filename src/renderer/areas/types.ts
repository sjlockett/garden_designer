import type { Point } from '../plot/geometry'

export type AreaType = 'raised-bed' | 'border' | 'path' | 'gravel' | 'decking'
export type BedMaterial = 'timber' | 'brick' | 'sleeper'

type AreaBase = { id: string; name: string; outline: Point[] }
export type RaisedBed = AreaBase & { type: 'raised-bed'; height: number; material: BedMaterial }
/** A drawn area: a bed to plant in, or a surface to walk on. */
export type Area = RaisedBed | (AreaBase & { type: Exclude<AreaType, 'raised-bed'> })
