// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { createHeldKeys, MAX_DT, walkDelta } from './input'

const keys = (...codes: string[]): ReadonlySet<string> => new Set(codes)
const FORWARD = { x: 0, z: 1 }

describe('walkDelta', () => {
  it('walks forward at 1.4 m/s', () => {
    const d = walkDelta(keys('KeyW'), FORWARD, 0.05)
    expect(d.x).toBeCloseTo(0, 9)
    expect(d.z).toBeCloseTo(0.07, 9)
  })

  it('clamps dt to MAX_DT', () => {
    expect(MAX_DT).toBe(0.1)
    expect(walkDelta(keys('KeyW'), FORWARD, 1).z).toBeCloseTo(0.14, 9)
  })

  it('hurries at 2.8 m/s with Shift and the arrow keys', () => {
    expect(walkDelta(keys('ArrowUp', 'ShiftLeft'), FORWARD, 0.05).z).toBeCloseTo(0.14, 9)
  })

  it('walks back with S', () => {
    expect(walkDelta(keys('KeyS'), FORWARD, 0.05).z).toBeCloseTo(-0.07, 9)
  })

  it('normalises diagonals', () => {
    const d = walkDelta(keys('KeyW', 'KeyD'), FORWARD, 0.05)
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(0.07, 9)
  })

  it('strafes right to −x when facing +z (right-handed, y up)', () => {
    expect(walkDelta(keys('KeyD'), FORWARD, 0.05).x).toBeCloseTo(-0.07, 9)
    expect(walkDelta(keys('ArrowLeft'), FORWARD, 0.05).x).toBeCloseTo(0.07, 9)
  })

  it('stands still with no keys, or opposite keys', () => {
    expect(walkDelta(keys(), FORWARD, 0.05)).toEqual({ x: 0, z: 0 })
    const d = walkDelta(keys('KeyW', 'KeyS'), FORWARD, 0.05)
    expect(Math.hypot(d.x, d.z)).toBe(0)
  })
})

describe('createHeldKeys', () => {
  let held: ReturnType<typeof createHeldKeys> | null = null
  afterEach(() => held?.dispose())
  const fire = (type: string, code: string, repeat = false) =>
    window.dispatchEvent(new KeyboardEvent(type, { code, repeat }))

  it('holds a key from keydown to keyup', () => {
    held = createHeldKeys(window)
    fire('keydown', 'KeyW')
    expect(held.held.has('KeyW')).toBe(true)
    fire('keyup', 'KeyW')
    expect(held.held.has('KeyW')).toBe(false)
  })

  it('ignores auto-repeat for a key it never saw go down', () => {
    held = createHeldKeys(window)
    fire('keydown', 'KeyW', true)
    expect(held.held.has('KeyW')).toBe(false)
  })

  it('lets go of everything when the window loses focus', () => {
    held = createHeldKeys(window)
    fire('keydown', 'KeyW')
    fire('keydown', 'ShiftLeft')
    window.dispatchEvent(new Event('blur'))
    expect(held.held.size).toBe(0)
  })

  it('stops listening once disposed', () => {
    held = createHeldKeys(window)
    held.dispose()
    fire('keydown', 'KeyW')
    expect(held.held.has('KeyW')).toBe(false)
  })
})
