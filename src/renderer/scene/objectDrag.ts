import type { Point } from '../plot/geometry'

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

/** The angle (degrees) of `p` about `centre`, measured like bench rotation: 0 along +x, 90 along -z, in [0, 360). */
export function pointerAngle(centre: Point, p: Point): number {
  const a = (Math.atan2(-(p.z - centre.z), p.x - centre.x) * 180) / Math.PI
  return (a + 360) % 360
}

/** The bench rotation while dragging the ring: the start rotation turned by the pointer's turn about the centre, snapped. */
export function ringRotation(centre: Point, press: Point, current: Point, startRotation: number): number {
  return snapAngle(startRotation + pointerAngle(centre, current) - pointerAngle(centre, press))
}
