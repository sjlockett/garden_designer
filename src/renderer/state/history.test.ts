import { describe, expect, it } from 'vitest'
import { rectangle } from '../plot/geometry'
import { defaultHouse } from '../house/house'
import { emptyHistory, record, redo, undo, type DesignData } from './history'

const design = (width: number): DesignData => {
  const boundary = rectangle(width, 8)
  return { boundary, groundType: 'lawn', existing: { atHouse: -0.15, fall: 0 }, terraces: [], house: defaultHouse(boundary), areas: [], ponds: [], lines: [], objects: [] }
}

describe('history', () => {
  it('record pushes, clears future and caps at 100', () => {
    let h = emptyHistory()
    h = record(h, design(1))
    expect(h.past).toEqual([design(1)])
    h = { ...h, future: [design(2)] }
    h = record(h, design(3))
    expect(h.future).toEqual([])
    expect(h.past).toHaveLength(2)
    for (let i = 0; i < 150; i++) h = record(h, design(10 + i))
    expect(h.past).toHaveLength(100)
    expect(h.past[0]).toEqual(design(10 + 50))
    expect(h.past[99]).toEqual(design(10 + 149))
  })

  it('consecutive records with the same group make one step', () => {
    let h = emptyHistory()
    h = record(h, design(1), 'name')
    h = record(h, design(2), 'name')
    h = record(h, design(3), 'name')
    expect(h.past).toEqual([design(1)])
    expect(h.lastGroup).toBe('name')
    h = record(h, design(4), 'other')
    h = record(h, design(5))
    h = record(h, design(6))
    expect(h.past).toEqual([design(1), design(4), design(5), design(6)])
    expect(h.lastGroup).toBeNull()
  })

  it('undo then redo round-trips', () => {
    expect(undo(emptyHistory(), design(1))).toBeNull()
    expect(redo(emptyHistory(), design(1))).toBeNull()
    let h = record(emptyHistory(), design(1), 'g')
    const u = undo(h, design(2))!
    expect(u.design).toEqual(design(1))
    expect(u.history.past).toEqual([])
    expect(u.history.future).toEqual([design(2)])
    expect(u.history.lastGroup).toBeNull()
    const r = redo(u.history, u.design)!
    expect(r.design).toEqual(design(2))
    expect(r.history.past).toEqual([design(1)])
    expect(r.history.future).toEqual([])
    expect(r.history.lastGroup).toBeNull()
    h = r.history
    // after undo, a grouped record starts a new step rather than merging
    const again = record(undo(record(h, design(2), 'g'), design(3))!.history, design(2), 'g')
    expect(again.past).toHaveLength(2)
  })
})
