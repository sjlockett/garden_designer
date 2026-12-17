import { describe, expect, it } from 'vitest'
import { itemLayout } from '../objects/ground'
import { newItem } from '../objects/items'
import type { Item } from '../objects/types'
import { deriveEdges } from '../terrain/edges'
import { fixtureDesign, patio } from '../walk/fixtures'
import { dragOutcome, pointerAngle, RING_GAP, RING_LIFT, ringHeight, ringRadius, ringRotation, snapAngle } from './objectDrag'

describe('dragOutcome', () => {
  const start = { x: 1, z: 1 }
  const elsewhere = { x: 3, z: 1 }

  it('treats a press that moved under 4 px as a select', () => {
    expect(dragOutcome(start, elsewhere, true, 3)).toBe('select')
    expect(dragOutcome(start, elsewhere, false, 3)).toBe('select')
  })

  it('commits a valid drag of 10 px', () => {
    expect(dragOutcome(start, elsewhere, true, 10)).toBe('commit')
  })

  it('reverts an invalid drag of 10 px', () => {
    expect(dragOutcome(start, elsewhere, false, 10)).toBe('revert')
  })

  it('treats exactly 4 px as a drag', () => {
    expect(dragOutcome(start, elsewhere, true, 4)).toBe('commit')
  })

  it('is just a select when the drag ends back where it started (no undo step)', () => {
    expect(dragOutcome(start, { x: 1, z: 1 }, true, 50)).toBe('select')
    expect(dragOutcome(start, { x: 1, z: 1 }, false, 50)).toBe('select')
  })
})

describe('snapAngle', () => {
  it('snaps to 15 degree steps in [0, 360)', () => {
    expect(snapAngle(7)).toBe(0)
    expect(snapAngle(8)).toBe(15)
    expect(snapAngle(52)).toBe(45)
    expect(snapAngle(-10)).toBe(345)
    expect(snapAngle(359)).toBe(0)
    expect(snapAngle(725)).toBe(0)
    expect(Object.is(snapAngle(-1), 0)).toBe(true)
  })
})

describe('pointerAngle', () => {
  const c = { x: 2, z: 3 }
  it('measures like bench rotation: 0 along +x, 90 along -z', () => {
    expect(pointerAngle(c, { x: 5, z: 3 })).toBeCloseTo(0)
    expect(pointerAngle(c, { x: 2, z: 1 })).toBeCloseTo(90)
    expect(pointerAngle(c, { x: 0, z: 3 })).toBeCloseTo(180)
    expect(pointerAngle(c, { x: 2, z: 4 })).toBeCloseTo(270)
  })
})

describe('ringRotation', () => {
  const c = { x: 0, z: 0 }
  it('turns the bench by how far the pointer has turned about the centre, snapped to 15 degrees', () => {
    // Pressed on +x, dragged to -z: a quarter turn anticlockwise from above.
    expect(ringRotation(c, { x: 1, z: 0 }, { x: 0, z: -1 }, 30)).toBe(120)
  })

  it('does not jump on press: no pointer turn keeps the start rotation (snapped)', () => {
    expect(ringRotation(c, { x: 0, z: 1 }, { x: 0, z: 1 }, 45)).toBe(45)
  })

  it('snaps small turns and wraps past 360', () => {
    const at = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), z: -Math.sin((deg * Math.PI) / 180) })
    expect(ringRotation(c, at(0), at(6), 0)).toBe(0)
    expect(ringRotation(c, at(0), at(9), 0)).toBe(15)
    expect(ringRotation(c, at(0), at(-20), 0)).toBe(345)
    expect(ringRotation(c, at(350), at(20), 345)).toBe(15)
  })
})

describe('ringHeight', () => {
  const d = fixtureDesign([patio()])
  const edges = deriveEdges(d)
  const bench: Item = { ...newItem('bench', 'i1', 1, { x: 2, z: 2 }), rotation: 0 }
  const groundUnder = (b: Item) => itemLayout(d, edges, b).baseY

  it('sits just above the ground under the stored bench', () => {
    expect(ringHeight(d, edges, bench, null)).toBeCloseTo(groundUnder(bench) + RING_LIFT)
  })

  it('follows a dragged bench onto another level', () => {
    const onPatio = { x: 2, z: -2.5 }
    const y = ringHeight(d, edges, bench, { position: onPatio })
    expect(y).toBeCloseTo(groundUnder({ ...bench, position: onPatio }) + RING_LIFT)
    expect(Math.abs(y - ringHeight(d, edges, bench, null))).toBeGreaterThan(0.05)
  })
})

describe('the rotate ring for every item type', () => {
  const d = fixtureDesign([patio()])
  const edges = deriveEdges(d)

  it('sits just above the base of a pergola and a shed', () => {
    for (const t of ['pergola', 'shed'] as const) {
      const item: Item = { ...newItem(t, 'i1', 1, { x: 2, z: 2 }), rotation: 45 }
      expect(ringHeight(d, edges, item, null), t).toBeCloseTo(itemLayout(d, edges, item).baseY + RING_LIFT)
    }
  })

  it('reaches beyond the longer side of the item', () => {
    const pergola: Item = { ...newItem('pergola', 'i1', 1, { x: 2, z: 2 }), width: 3, depth: 4.2 }
    expect(ringRadius(pergola)).toBeCloseTo(2.1 + RING_GAP)
    expect(ringRadius({ ...pergola, width: 5 })).toBeCloseTo(2.5 + RING_GAP)
  })
})
