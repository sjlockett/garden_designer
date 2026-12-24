import type { Point } from '../plot/geometry'
import type { Pond, PondEdging } from './types'

export const POND_DEPTH = 0.6
export const POND_DEPTH_LIMITS = [0.2, 1.5] as const
/** `width` is how far the edging reaches out from the water's edge. */
export const EDGINGS: { value: PondEdging; label: string; width: number }[] = [
  { value: 'stone', label: 'Stone', width: 0.3 },
  { value: 'decking', label: 'Decking', width: 0.5 },
  { value: 'liner', label: 'Liner', width: 0.1 }
]

export const edgingWidth = (pond: Pond): number => EDGINGS.find((e) => e.value === pond.edging)!.width

export const newPond = (id: string, n: number, outline: Point[]): Pond => ({ id, name: `Pond ${n}`, outline, depth: POND_DEPTH, edging: 'stone' })
