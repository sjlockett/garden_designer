import type { Point } from '../plot/geometry'

/** Longest frame time the walker acts on, in seconds: a stall must not fling it. */
export const MAX_DT = 0.1
export const WALK_SPEED = 1.4
export const RUN_SPEED = 2.8

const FORWARD = ['KeyW', 'ArrowUp']
const BACK = ['KeyS', 'ArrowDown']
const LEFT = ['KeyA', 'ArrowLeft']
const RIGHT = ['KeyD', 'ArrowRight']
const RUN = ['ShiftLeft', 'ShiftRight']

const any = (held: ReadonlySet<string>, codes: string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0)

/**
 * The plan-space move for one frame. `forward` is the unit look direction flattened to the plan;
 * right is forward turned clockwise seen from above (−x when facing +z, with y up).
 */
export function walkDelta(held: ReadonlySet<string>, forward: Point, dt: number): Point {
  const ahead = any(held, FORWARD) - any(held, BACK)
  const side = any(held, RIGHT) - any(held, LEFT)
  const right = { x: -forward.z, z: forward.x }
  const x = forward.x * ahead + right.x * side
  const z = forward.z * ahead + right.z * side
  const length = Math.hypot(x, z)
  if (length < 1e-9) return { x: 0, z: 0 }
  const distance = (any(held, RUN) ? RUN_SPEED : WALK_SPEED) * Math.min(dt, MAX_DT)
  return { x: (x / length) * distance, z: (z / length) * distance }
}

/**
 * The keys held down, by `KeyboardEvent.code`. Auto-repeat of a key it never saw go down is
 * ignored (so the W that entered walk mode doesn't walk), and losing focus lets go of everything.
 */
export function createHeldKeys(target: Window): { held: ReadonlySet<string>; dispose(): void } {
  const held = new Set<string>()
  const down = (e: KeyboardEvent): void => {
    if (!e.repeat) held.add(e.code)
  }
  const up = (e: KeyboardEvent): void => {
    held.delete(e.code)
  }
  const clear = (): void => held.clear()
  target.addEventListener('keydown', down)
  target.addEventListener('keyup', up)
  target.addEventListener('blur', clear)
  return {
    held,
    dispose() {
      target.removeEventListener('keydown', down)
      target.removeEventListener('keyup', up)
      target.removeEventListener('blur', clear)
      held.clear()
    }
  }
}
