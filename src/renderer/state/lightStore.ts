import { create } from 'zustand'

/**
 * Where the light comes from, in degrees: `direction` clockwise from the top of the top view, `height` above the
 * horizon. A setting of the app, not of the garden: it isn't in garden files or undo.
 */
export type Light = { direction: number; height: number }

export const LIGHT_LIMITS = { direction: [0, 355], height: [10, 90] } as const
const DEFAULT: Light = { direction: 125, height: 55 }
const KEY = 'light'
/** Far enough back that everything in the garden is in front of the light, however low it is. */
const DISTANCE = 80

function clamped(v: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
}

/** The light last used, or the default if there is none or it can't be read. */
export function readLight(): Light {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Light> | null
    return { direction: clamped(l?.direction, LIGHT_LIMITS.direction, DEFAULT.direction), height: clamped(l?.height, LIGHT_LIMITS.height, DEFAULT.height) }
  } catch {
    return DEFAULT
  }
}

export const useLightStore = create<Light>()(readLight)

export function setLight(patch: Partial<Light>): void {
  useLightStore.setState(patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(useLightStore.getState()))
  } catch {
    // Not remembered for next time, but it still works now.
  }
}

export function lightPosition({ direction, height }: Light): [number, number, number] {
  const a = (direction * Math.PI) / 180
  const h = (height * Math.PI) / 180
  const level = DISTANCE * Math.cos(h)
  return [level * Math.sin(a), DISTANCE * Math.sin(h), -level * Math.cos(a)]
}
