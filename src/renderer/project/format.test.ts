import { describe, expect, it } from 'vitest'
import { stressDesign } from '../objects/stress'
import { rectangle } from '../plot/geometry'
import { designOf, initialPlotState } from '../state/plotStore'
import type { Design } from '../terrain/types'
import { parseDesign, serialiseDesign } from './format'

const square = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1 }]
const line = { name: 'L', closed: false, height: 1, points: [{ x: 0, z: 0 }, { x: 2, z: 0 }] }
/** One of every kind of thing with fields of its own. */
const full: Design = {
  ...designOf(initialPlotState()),
  groundType: 'soil',
  existing: { atHouse: -0.2, fall: 0.4 },
  terraces: [{ id: 't1', name: 'Patio “A”', outline: square, height: 0.3, surface: 'paving', flights: [{ id: 'f1', edgeIndex: 2, offset: 0, width: 1 }] }],
  areas: [{ id: 'a1', name: 'Bed', type: 'raised-bed', outline: square, height: 0.4, material: 'brick' }, { id: 'a2', name: '', type: 'path', outline: square }],
  ponds: [{ id: 'o1', name: 'Pond', outline: square, depth: 0.6, edging: 'stone' }],
  lines: [
    { ...line, id: 'l1', type: 'fence', style: 'picket' },
    { ...line, id: 'l2', type: 'wall', thickness: 0.2, points: square, closed: true },
    { ...line, id: 'l3', type: 'hedge', width: 0.5 }
  ],
  objects: [
    { id: 'p1', name: 'Oak', kind: 'plant', form: 'tree', position: { x: 1, z: 1 }, height: 6, spread: 4 },
    { id: 'p2', name: 'Fern', kind: 'plant', form: 'tree', species: 'tree-fern', position: { x: 2, z: 1 }, height: 2, spread: 3 },
    { id: 'p4', name: 'Screen', kind: 'plant', form: 'tree', species: 'photinia-pleached', position: { x: 0, z: 2 }, height: 3.2, spread: 1.5, rotation: 45 },
    { id: 'i1', name: 'Shed', kind: 'item', type: 'shed', position: { x: -2, z: 1 }, rotation: 30, width: 2.4, depth: 1.8, height: 2.3 }
  ]
}

/** The full design's file with a change made to it by hand. */
function edited(change: (file: any) => void): string {
  const file = JSON.parse(serialiseDesign(full))
  change(file)
  return JSON.stringify(file)
}

describe('garden files', () => {
  it('come back exactly as saved', () => {
    for (const design of [full, designOf(initialPlotState()), stressDesign()]) {
      expect(parseDesign(serialiseDesign(design))).toEqual({ ok: true, design })
    }
  })

  it('open after a trip through Notepad, dropping anything unknown', () => {
    const text = '\uFEFF' + edited((f) => { f.design.extra = 1; f.design.house.colour = 'red' })
    expect(parseDesign(text)).toEqual({ ok: true, design: full })
  })

  it('from version 1 still open', () => {
    const old = { ...full, objects: full.objects.filter((o) => o.id !== 'p2') }
    const text = serialiseDesign(old).replace('"version":2', '"version":1')
    expect(text).toContain('"version":1')
    expect(parseDesign(text)).toEqual({ ok: true, design: old })
  })

  it('from a newer version say so, whatever is in them', () => {
    expect(parseDesign(edited((f) => { f.version = 3; f.design = null }))).toEqual({ ok: false, reason: 'newer' })
  })

  it.each<[string, (f: any) => void]>([
    ['another format', (f) => { f.format = 'other' }],
    ['no version', (f) => { delete f.version }],
    ['a missing list', (f) => { delete f.design.ponds }],
    ['text for a number', (f) => { f.design.ponds[0].depth = '0.6' }],
    ['an absurd number', (f) => { f.design.objects[0].position.x = 1e300 }],
    ['a size of nothing', (f) => { f.design.objects[3].width = 0 }],
    ['an unknown type', (f) => { f.design.objects[3].type = 'toString' }],
    ['an unknown plant', (f) => { f.design.objects[1].species = 'triffid' }],
    ['a repeated id', (f) => { f.design.areas[1].id = 'a1' }],
    ['steps on an edge that is not there', (f) => { f.design.terraces[0].flights[0].edgeIndex = 4 }],
    ['a house on an edge that is not there', (f) => { f.design.house.edgeIndex = 9 }],
    ['a house without a door', (f) => { f.design.house.openings = [] }],
    ['a plot that crosses itself', (f) => { const [a, b, c, d] = rectangle(4, 4); f.design.boundary = [a, c, b, d] }],
    ['a line with one point', (f) => { f.design.lines[0].points.pop() }]
  ])('with %s are refused', (_, change) => {
    expect(parseDesign(edited(change))).toEqual({ ok: false, reason: 'damaged' })
  })

  it('cut short, empty or not JSON are refused', () => {
    const text = serialiseDesign(full)
    for (const t of [text.slice(0, -20), '', 'null', '[]', 'hello']) expect(parseDesign(t)).toEqual({ ok: false, reason: 'damaged' })
  })
})
