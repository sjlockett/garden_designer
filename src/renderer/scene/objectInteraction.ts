import { Raycaster, Vector2, type Camera, type Ray } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import type { Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import { DRAG_THRESHOLD_PX } from './objectDrag'

export const CROWN_COLOUR = '#5a9a45'
export const PERENNIAL_COLOUR = '#9b6fa8'
export const GRASS_COLOUR = '#a3b354'
export const STEM_COLOUR = '#6b4f33'
export const WOOD_COLOUR = '#a77b4f'
export const SELECTED_COLOUR = '#ffd54a'
export const FLAGGED_COLOUR = '#e0603a'
/** An object being dragged (or a preview) where it can't go. */
export const INVALID_COLOUR = '#d62828'

export type ObjectPointerDown = (id: string, e: ThreeEvent<PointerEvent>) => void

/** A drag or rotate preview: draw object `id` here instead of where the design has it. */
export type ObjectOverride = { id: string; position: Point; rotation?: number; valid: boolean }

/** True when object meshes should take pointer events: only in select mode, outside walk. */
export const objectsInteractive = (mode: string, view: string): boolean => mode === 'select' && view !== 'walk'

/** A raycast that never hits, so a mesh lets pointer events through to whatever is behind it. */
export const noRaycast = (): void => {}

/** A click (not a drag) on an object in select mode stops here and selects it, instead of reaching the ground. */
export function clickObject(id: string, e: ThreeEvent<MouseEvent>): void {
  const s = usePlotStore.getState()
  if (e.delta > DRAG_THRESHOLD_PX || !objectsInteractive(s.mode, s.view)) return
  e.stopPropagation()
  s.selectObject(id)
}

const raycaster = new Raycaster()
const ndc = new Vector2()

/** The camera ray through a DOM pointer event's position on `el`. Reused: copy it if you keep it. */
export function rayFromPointer(el: HTMLElement, camera: Camera, e: { clientX: number; clientY: number }): Ray {
  const r = el.getBoundingClientRect()
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  return raycaster.ray
}

export type Controls = { enabled: boolean } | null

export type PointerSession = {
  /** Pointer moved; `movedPx` is the straight-line travel from the press. */
  move(e: PointerEvent, movedPx: number): void
  /** The gesture ended: 'up' on release, 'cancel' on Escape, pointer cancel, lost capture or unmount. */
  end(how: 'up' | 'cancel', movedPx: number): void
}

/**
 * Run a captured pointer drag on `el` (the canvas), like TerraceHandles: capture the pointer, mark the store as
 * dragging (undo is refused meanwhile) and disable orbit controls. Every end path undoes all three before calling
 * `end`. `controls` is read at the start and again at the end, so a camera swap mid-drag re-enables the live controls.
 * Returns a function that cancels the drag (for unmount), or null if the session already ended (the pointer could
 * not be captured), so a caller never holds a cancel function for a session that is gone.
 */
export function startPointerSession(
  el: HTMLElement,
  controls: () => Controls,
  press: { pointerId: number; clientX: number; clientY: number },
  session: PointerSession
): (() => void) | null {
  let done = false
  let moved = 0
  const travel = (e: { clientX: number; clientY: number }) => Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY)

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return
    moved = Math.max(moved, travel(e))
    session.move(e, moved)
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return
    moved = Math.max(moved, travel(e))
    finish('up')
  }
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId === press.pointerId) finish('cancel')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    finish('cancel')
  }

  function finish(how: 'up' | 'cancel'): void {
    if (done) return
    done = true
    // Remove the listeners before releasing capture, so the lost-capture event that follows is ignored.
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onCancel)
    el.removeEventListener('lostpointercapture', onCancel)
    window.removeEventListener('keydown', onKey, true)
    if (el.hasPointerCapture(press.pointerId)) el.releasePointerCapture(press.pointerId)
    usePlotStore.getState().setDragging(false)
    const live = controls()
    if (live) live.enabled = true
    session.end(how, moved)
  }

  usePlotStore.getState().setDragging(true)
  const atPress = controls()
  if (atPress) atPress.enabled = false
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  el.addEventListener('lostpointercapture', onCancel)
  // Capture phase, so Escape ends the drag before any other Escape handler (e.g. leaving a mode) sees it.
  window.addEventListener('keydown', onKey, true)
  try {
    el.setPointerCapture(press.pointerId)
  } catch {
    // The pointer is already gone (e.g. released before this ran): nothing to drag.
    finish('cancel')
    return null
  }
  return () => finish('cancel')
}
