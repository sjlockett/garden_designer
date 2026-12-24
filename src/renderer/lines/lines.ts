import { isSimplePolygon, setEdgeLength, type Point } from '../plot/geometry'
import type { FenceStyle, Line, LinePatch, LineType } from './types'

export const LINE_LABELS: Record<LineType, string> = { fence: 'Fence', wall: 'Garden wall', hedge: 'Hedge' }
export const LINE_TYPES: LineType[] = ['fence', 'wall', 'hedge']
export const FENCE_STYLES: { value: FenceStyle; label: string; height: number }[] = [
  { value: 'panel', label: 'Panels', height: 1.8 },
  { value: 'picket', label: 'Picket', height: 0.9 }
]
/** Allowed [lowest, highest] sizes, in metres. */
export const LINE_LIMITS = {
  fence: { height: [0.3, 2.5] },
  wall: { height: [0.3, 2.5], thickness: [0.1, 0.4] },
  hedge: { height: [0.3, 4], width: [0.3, 2] }
} as const
/** A fence is as thick as its posts. */
export const FENCE_THICKNESS = 0.1

const styleHeight = (style: FenceStyle): number => FENCE_STYLES.find((s) => s.value === style)!.height

export function newLine(type: LineType, id: string, n: number, points: Point[], closed: boolean): Line {
  const base = { id, name: `${LINE_LABELS[type]} ${n}`, points, closed }
  switch (type) {
    case 'fence':
      return { ...base, type, style: 'panel', height: styleHeight('panel') }
    case 'wall':
      return { ...base, type, height: 1, thickness: 0.2 }
    case 'hedge':
      return { ...base, type, height: 1.2, width: 0.6 }
  }
}

export function lineThickness(line: Line): number {
  if (line.type === 'wall') return line.thickness
  return line.type === 'hedge' ? line.width : FENCE_THICKNESS
}

const within = (v: number, [lo, hi]: readonly [number, number]): boolean => Number.isFinite(v) && v >= lo && v <= hi

/** The line with `patch` applied, or null if a size is out of range or doesn't belong to the line's type. */
export function patchedLine(line: Line, patch: LinePatch): Line | null {
  const { height = line.height, style, thickness, width } = patch
  if (!within(height, LINE_LIMITS[line.type].height)) return null
  switch (line.type) {
    case 'fence': {
      if (thickness !== undefined || width !== undefined) return null
      const next = { ...line, height, style: style ?? line.style }
      // A height nobody typed follows the style: a picket fence is lower than panels.
      if (patch.height === undefined && next.style !== line.style && line.height === styleHeight(line.style)) next.height = styleHeight(next.style)
      return next
    }
    case 'wall': {
      const next = { ...line, height, thickness: thickness ?? line.thickness }
      return style === undefined && width === undefined && within(next.thickness, LINE_LIMITS.wall.thickness) ? next : null
    }
    case 'hedge': {
      const next = { ...line, height, width: width ?? line.width }
      return style === undefined && thickness === undefined && within(next.width, LINE_LIMITS.hedge.width) ? next : null
    }
  }
}

/** The number of segments: one per pair of neighbouring points, and one back to the start of a loop. */
export const segmentCount = (line: Line): number => (line.closed ? line.points.length : line.points.length - 1)

/** The length of each segment as drawn, for the panel. */
export function segmentLengths(line: Line): number[] {
  return Array.from({ length: segmentCount(line) }, (_, i) => {
    const a = line.points[i]
    const b = line.points[(i + 1) % line.points.length]
    return Math.hypot(b.x - a.x, b.z - a.z)
  })
}

/** The points with segment `i` made `length` long: an open line's later points slide along; a loop works as the plot does. */
export function withSegmentLength(line: Line, i: number, length: number): Point[] | null {
  if (line.closed) return setEdgeLength(line.points, i, length)
  const a = line.points[i]
  const b = line.points[i + 1]
  if (a === undefined || b === undefined || !(length > 0)) return null
  const now = Math.hypot(b.x - a.x, b.z - a.z)
  if (now < 1e-9) return null
  const k = (length - now) / now
  return line.points.map((p, j) => (j <= i ? p : { x: p.x + (b.x - a.x) * k, z: p.z + (b.z - a.z) * k }))
}

/** Enough points, none doubled up, and a loop that doesn't cross itself. */
export function validPoints(points: Point[], closed: boolean): boolean {
  if (closed) return isSimplePolygon(points)
  return points.length >= 2 && points.every((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 1e-6)
}
