import { EPS, edgeFrame, edgeLengths, type Point } from '../plot/geometry'
import type { House, Opening } from '../terrain/types'

const DOOR_WIDTH = 0.9
const DOOR_HEIGHT = 2.1
const WINDOW_SIZE = 1.2
const WINDOW_SILL = 0.9
const DEFAULT_DEPTH = 8
const DEFAULT_HEIGHT = 5.5

/** Door centred (narrowed to fit a wall shorter than a door), plus a window centred in each half beside it that is wide enough. */
export function defaultOpenings(width: number): Opening[] {
  const doorWidth = Math.min(DOOR_WIDTH, width)
  const doorOffset = (width - doorWidth) / 2
  const openings: Opening[] = [
    { id: 'door', kind: 'door', offset: doorOffset, width: doorWidth, height: DOOR_HEIGHT, sill: 0 }
  ]
  const window = (id: string, halfStart: number, halfWidth: number): void => {
    if (halfWidth < WINDOW_SIZE - EPS) return
    openings.push({
      id,
      kind: 'window',
      offset: halfStart + (halfWidth - WINDOW_SIZE) / 2,
      width: WINDOW_SIZE,
      height: WINDOW_SIZE,
      sill: WINDOW_SILL
    })
  }
  window('win-1', 0, doorOffset)
  window('win-2', doorOffset + doorWidth, width - doorOffset - doorWidth)
  return openings
}

/** The index of the longest boundary edge (the lowest index on ties): where a new house goes. */
export function longestEdge(boundary: Point[]): number {
  const lengths = edgeLengths(boundary)
  return lengths.reduce((best, len, i) => (len > lengths[best] + EPS ? i : best), 0)
}

export function defaultHouse(boundary: Point[]): House {
  const edgeIndex = longestEdge(boundary)
  const width = edgeFrame(boundary, edgeIndex).length
  return {
    edgeIndex,
    offset: 0,
    width,
    depth: DEFAULT_DEPTH,
    height: DEFAULT_HEIGHT,
    openings: defaultOpenings(width)
  }
}

/** The wall's ends as seen from the garden looking outward; `along` runs left to right. */
export function houseWall(
  boundary: Point[],
  house: House
): { left: Point; right: Point; along: Point; outward: Point } {
  const { start, end, length, inward } = edgeFrame(boundary, house.edgeIndex)
  const outward = { x: -inward.x + 0, z: -inward.z + 0 }
  const key = (p: Point): number => p.x * outward.z - p.z * outward.x
  const [from, to] = key(start) >= key(end) ? [start, end] : [end, start]
  const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
  const left = { x: from.x + along.x * house.offset, z: from.z + along.z * house.offset }
  const right = { x: left.x + along.x * house.width, z: left.z + along.z * house.width }
  return { left, right, along, outward }
}

export function openingsError(house: House): 'off-wall' | 'overlap' | 'no-door' | null {
  if (house.openings.filter((o) => o.kind === 'door').length !== 1) return 'no-door'
  if (house.openings.some((o) => o.offset < -EPS || o.offset + o.width > house.width + EPS)) return 'off-wall'
  const sorted = [...house.openings].sort((a, b) => a.offset - b.offset)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].offset < sorted[i - 1].offset + sorted[i - 1].width - EPS) return 'overlap'
  }
  return null
}

/**
 * Resize the house to an edge of the given length, or null if its openings no longer fit.
 * Openings are packed from the right end: working leftwards, each one is pushed left only as
 * far as needed to clear the wall's end or the opening to its right.
 */
export function fitHouseToEdge(house: House, edgeLength: number): House | null {
  const width = Math.min(house.width, edgeLength)
  const offset = Math.min(Math.max(house.offset, 0), edgeLength - width)
  const packed = new Map<string, number>()
  let limit = width
  for (const o of [...house.openings].sort((a, b) => b.offset - a.offset)) {
    const at = Math.min(o.offset, limit - o.width)
    packed.set(o.id, at)
    limit = at
  }
  const openings = house.openings.map((o) => ({ ...o, offset: packed.get(o.id) ?? o.offset }))
  if (openings.some((o) => o.offset < -EPS)) return null
  const fitted = { ...house, width, offset, openings }
  return openingsError(fitted) === null ? fitted : null
}

/** Reset to the longest edge, full width, keeping depth, height and any openings that still fit. */
export function houseForNewBoundary(boundary: Point[], prev: House): House {
  const edgeIndex = longestEdge(boundary)
  const width = edgeFrame(boundary, edgeIndex).length
  const base: House = { edgeIndex, offset: 0, width, depth: prev.depth, height: prev.height, openings: prev.openings }
  return openingsError(base) === null ? base : { ...base, openings: defaultOpenings(width) }
}
