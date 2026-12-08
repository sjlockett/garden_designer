import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Vector3, type PerspectiveCamera as PerspectiveCameraImpl } from 'three'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera, PointerLockControls } from '@react-three/drei'
import type { PointerLockControls as PointerLockControlsImpl } from 'three-stdlib'
import { usePlotStore } from '../state/plotStore'
import { deriveEdges } from '../terrain/edges'
import { EYE_HEIGHT, easeHeight, walkGroundAt } from '../walk/ground'
import { createHeldKeys, MAX_DT, walkDelta } from '../walk/input'
import { moveWalker } from '../walk/move'
import { walkObstacles } from '../walk/obstacles'
import { walkStart } from '../walk/start'
import { useDesign } from './useDesign'

/** The canvas: clicking it (re)captures the mouse for looking around. */
export const WALK_LOCK_SELECTOR = '[data-testid="viewport"] canvas'
/** Keeps looking up and down just short of straight up and straight down. */
const PITCH_MARGIN = 0.05

const look = new Vector3()

/** First-person walking: WASD/arrows to move, the mouse to look, held to the ground and stopped by walls. */
export function WalkRig() {
  const design = useDesign()
  const edges = useMemo(() => deriveEdges(design), [design])
  const obstacles = useMemo(() => walkObstacles(design, edges), [design, edges])
  // Where you start is fixed for this walk; the design can't change while walking.
  const start = useMemo(() => walkStart(design, obstacles), [])

  const camera = useRef<PerspectiveCameraImpl>(null)
  const controls = useRef<PointerLockControlsImpl>(null)
  const pos = useRef(start.position)
  const eye = useRef(walkGroundAt(design, edges, start.position) + EYE_HEIGHT)
  const keys = useMemo(() => createHeldKeys(window), [])
  useEffect(() => () => keys.dispose(), [keys])

  useLayoutEffect(() => {
    const cam = camera.current
    if (cam === null) return
    cam.position.set(pos.current.x, eye.current, pos.current.z)
    cam.lookAt(pos.current.x + start.facing.x, eye.current, pos.current.z + start.facing.z)
  }, [])

  // Capture the mouse straight away. Chromium may refuse (for example just after leaving walk
  // mode); the overlay then asks for a click on the canvas, which locks via the selector.
  useEffect(() => {
    try {
      const pending = (controls.current?.domElement as HTMLElement | undefined)?.requestPointerLock?.()
      if (pending instanceof Promise) pending.catch(() => {})
    } catch {
      // The overlay's prompt covers a refusal.
    }
  }, [])

  // Esc while the mouse isn't captured leaves walk mode. (Esc while captured only releases the
  // capture, with no key event; onUnlock handles that.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'Escape' && document.pointerLockElement === null) usePlotStore.getState().leaveWalk()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /** Losing the capture with the window still focused means Esc; losing focus (alt-tab) keeps you walking. */
  const onUnlock = (): void => {
    if (document.hasFocus()) usePlotStore.getState().leaveWalk()
  }

  useFrame((_, dt) => {
    const cam = camera.current
    if (cam === null) return
    cam.getWorldDirection(look)
    const length = Math.hypot(look.x, look.z)
    if (length > 1e-6) {
      const forward = { x: look.x / length, z: look.z / length }
      pos.current = moveWalker(pos.current, walkDelta(keys.held, forward, dt), obstacles)
    }
    eye.current = easeHeight(eye.current, walkGroundAt(design, edges, pos.current) + EYE_HEIGHT, Math.min(dt, MAX_DT))
    cam.position.set(pos.current.x, eye.current, pos.current.z)
  })

  return (
    <>
      <PerspectiveCamera ref={camera} makeDefault fov={70} near={0.05} far={500} />
      <PointerLockControls
        ref={controls}
        selector={WALK_LOCK_SELECTOR}
        minPolarAngle={PITCH_MARGIN}
        maxPolarAngle={Math.PI - PITCH_MARGIN}
        onUnlock={onUnlock}
      />
    </>
  )
}
