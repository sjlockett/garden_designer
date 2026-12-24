import type { Point } from '../plot/geometry'

export type PondEdging = 'stone' | 'decking' | 'liner'
/** A pond dug inside `outline`; its edging lies round the outside. `depth` is measured from the lowest edge. */
export type Pond = { id: string; name: string; outline: Point[]; depth: number; edging: PondEdging }
