import type { Point } from '../plot/geometry'
import type { Area, AreaType, BedMaterial } from './types'

export const AREA_LABELS: Record<AreaType, string> = {
  'raised-bed': 'Raised bed',
  border: 'Border',
  path: 'Path',
  gravel: 'Gravel',
  decking: 'Decking'
}

/** The catalogue's groups of drawn areas. */
export const AREA_GROUPS: { group: 'Beds' | 'Landscaping'; types: AreaType[] }[] = [
  { group: 'Beds', types: ['raised-bed', 'border'] },
  { group: 'Landscaping', types: ['path', 'gravel', 'decking'] }
]

export const BED_MATERIALS: { value: BedMaterial; label: string }[] = [
  { value: 'timber', label: 'Timber' },
  { value: 'brick', label: 'Brick' },
  { value: 'sleeper', label: 'Sleepers' }
]

export const BED_HEIGHT = 0.4
export const BED_HEIGHT_LIMITS = [0.15, 1] as const

/** Beds hold plants and may not overlap any other area. */
export const isBed = (type: AreaType): boolean => type === 'raised-bed' || type === 'border'

export function newArea(type: AreaType, id: string, n: number, outline: Point[]): Area {
  const base = { id, name: `${AREA_LABELS[type]} ${n}`, outline }
  return type === 'raised-bed' ? { ...base, type, height: BED_HEIGHT, material: 'timber' } : { ...base, type }
}

export const movedOutline = (outline: Point[], delta: Point): Point[] => outline.map((p) => ({ x: p.x + delta.x, z: p.z + delta.z }))
