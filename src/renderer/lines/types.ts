import type { Point } from '../plot/geometry'

export type LineType = 'fence' | 'wall' | 'hedge'
export type FenceStyle = 'panel' | 'picket'

type LineBase = { id: string; name: string; points: Point[]; closed: boolean }
export type Fence = LineBase & { type: 'fence'; style: FenceStyle; height: number }
export type GardenWall = LineBase & { type: 'wall'; height: number; thickness: number }
export type Hedge = LineBase & { type: 'hedge'; height: number; width: number }
/** A fence, garden wall or hedge drawn through points; `closed` joins the last point to the first. */
export type Line = Fence | GardenWall | Hedge
/** The sizes and style a line's fields can change. */
export type LinePatch = { height?: number; style?: FenceStyle; thickness?: number; width?: number }
