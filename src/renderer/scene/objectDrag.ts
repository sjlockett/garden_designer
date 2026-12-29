import type { Point } from '../plot/geometry'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { plantDepth } from '../objects/plant'
import type { Item, Plant } from '../objects/types'
import type { DerivedEdges } from '../terrain/edges'
import type { Ground } from '../terrain/types'

/** Pointer travel (px) below which a press on an object is just a select. */
export const DRAG_THRESHOLD_PX = 4
/** The rotate ring snaps to this many degrees. */
export const RING_SNAP_DEGREES = 15

export type DragOutcome = 'select' | 'commit' | 'revert'

/**
 * What releasing an object drag does. Under 4 px of travel, or ending back at the start, is just a select
 * (no undo step, no notice); otherwise a valid spot commits and an invalid one reverts.
 */
export function dragOutcome(start: Point, current: Point, valid: boolean, movedPx: number): DragOutcome {
  if (movedPx < DRAG_THRESHOLD_PX) return 'select'
  if (start.x === current.x && start.z === current.z) return 'select'
  return valid ? 'commit' : 'revert'
}

/** `degrees` snapped to the ring step, in [0, 360). */
export function snapAngle(degrees: number, step = RING_SNAP_DEGREES): number {
  const snapped = Math.round(degrees / step) * step
  return (((snapped % 360) + 360) % 360) + 0
}

/** The angle (degrees) of `p` about `centre`, measured like item rotation: 0 along +x, 90 along -z, in [0, 360). */
export function pointerAngle(centre: Point, p: Point): number {
  const a = (Math.atan2(-(p.z - centre.z), p.x - centre.x) * 180) / Math.PI
  return (a + 360) % 360
}

/** The item rotation while dragging the ring: the start rotation turned by the pointer's turn about the centre, snapped. */
export function ringRotation(centre: Point, press: Point, current: Point, startRotation: number): number {
  return snapAngle(startRotation + pointerAngle(centre, current) - pointerAngle(centre, press))
}

/** The rotate ring floats this far above the base of the item. */
export const RING_LIFT = 0.03

/**
 * Height of the rotate ring around `item`: just above its base (the highest ground under it), at the drag or rotate
 * preview when there is one, so the ring follows an item dragged onto another terrace level.
 */
export function ringHeight(
  ground: Ground,
  edges: DerivedEdges,
  item: Item | Plant,
  preview: { position: Point; rotation?: number } | null
): number {
  const position = preview?.position ?? item.position
  if (item.kind === 'plant') return plantBaseHeight(ground, edges, { ...item, position }) + RING_LIFT
  return itemLayout(ground, edges, { ...item, position, rotation: preview?.rotation ?? item.rotation }).baseY + RING_LIFT
}

/** The rotate ring sits this far beyond the item's half size. */
export const RING_GAP = 0.3

/** Radius of the rotate ring around `item`: clear of its longer side, for any item type or flat plant. */
export function ringRadius(item: Pick<Item, 'width' | 'depth'> | Plant): number {
  if ('spread' in item) return Math.max(item.spread, plantDepth(item)) / 2 + RING_GAP
  return Math.max(item.width, item.depth) / 2 + RING_GAP
}
