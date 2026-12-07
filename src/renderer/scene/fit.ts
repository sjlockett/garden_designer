import { bounds, type Point } from '../plot/geometry'

/** Orthographic zoom is pixels per metre. */
export const MIN_ZOOM = 1
export const MAX_ZOOM = 500

/** Visible extent relative to the plot: 15% margin on each side. */
const VIEW_FACTOR = 1.3
/** Plots smaller than this (m) are framed as if they were this size. */
const MIN_EXTENT = 1

export type TopViewFit = { centre: Point; zoom: number }

/** Camera centre and orthographic zoom that frame the plot in a viewport of the given pixel size. */
export function fitTopView(poly: Point[], viewWidth: number, viewHeight: number): TopViewFit {
  const b = bounds(poly)
  const width = Math.max(b.maxX - b.minX, MIN_EXTENT)
  const depth = Math.max(b.maxZ - b.minZ, MIN_EXTENT)
  const zoom = Math.min(viewWidth / (width * VIEW_FACTOR), viewHeight / (depth * VIEW_FACTOR))

  return {
    centre: { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 },
    zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
  }
}
