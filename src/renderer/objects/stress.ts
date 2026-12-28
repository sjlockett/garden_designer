import { newArea } from '../areas/areas'
import type { Area, AreaType } from '../areas/types'
import { rectangle } from '../plot/geometry'
import { defaultHouse } from '../house/house'
import { newLine } from '../lines/lines'
import type { Line, LineType } from '../lines/types'
import type { Design } from '../terrain/types'
import { newPond } from '../ponds/ponds'
import { newItem, POLE_SIZE } from './items'
import { newPlant } from './plant'
import { SPECIES, SPECIES_IDS } from './species'
import type { GardenObject, Item, ItemType, PlantForm } from './types'

const WIDTH = 40
const LENGTH = 30
const COLS = 20
const ROWS = 15
const PLANTS = 2000
const ITEMS = 300
/** Nothing stands within this distance of the walk start (just outside the back door). */
const START_CLEAR = 3.5
/** A lane this wide (half-width) stays clear of plants down the middle, so the walker has somewhere to go. */
const LANE = 1.2
/** Plants keep at least this far outside an item's rectangle. */
const PLANT_CLEAR = 0.15
const ITEM_TYPES: ItemType[] = ['bench', 'table', 'chair', 'parasol']
/** Gap between the larger items in the front strip. */
const STRIP_GAP = 0.3
/** The front strip (beyond the grid's last row): sheds, greenhouses and loungers in one row, summerhouses and pergolas in the next. */
const STRIP_ROWS: { z: number; types: ItemType[] }[] = [
  { z: 11.8, types: ['shed', 'greenhouse', 'lounger', 'shed', 'greenhouse', 'lounger', 'shed', 'greenhouse', 'lounger', 'shed', 'greenhouse', 'lounger'] },
  { z: 13.9, types: ['summerhouse', 'pergola', 'summerhouse', 'pergola', 'summerhouse', 'pergola', 'summerhouse', 'pergola'] }
]
const STRIP_ITEMS = STRIP_ROWS.reduce((n, r) => n + r.types.length, 0)
const PLANT_FORMS_CYCLE: PlantForm[] = ['tree', 'shrub', 'perennial', 'grass']

/** A small seeded generator (mulberry32), so the design is the same every time. */
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const AREA_TYPES: AreaType[] = ['raised-bed', 'border', 'path', 'gravel', 'decking']

/** 40 areas of all five types, 1.2 m square, in two rows between the house and the items, either side of the walk start. */
function stressAreas(): Area[] {
  const areas: Area[] = []
  for (const z of [-14.2, -12.6]) {
    for (let i = 0; i < 20; i++) {
      const x = i < 10 ? -19 + 1.5 * i : 4.3 + 1.5 * (i - 10)
      const n = areas.length + 1
      const outline = [{ x, z }, { x: x + 1.2, z }, { x: x + 1.2, z: z + 1.2 }, { x, z: z + 1.2 }]
      areas.push(newArea(AREA_TYPES[(n - 1) % AREA_TYPES.length], `a${n}`, n, outline))
    }
  }
  return areas
}

/** 3 ponds down the middle lane, well beyond the walk start. */
const stressPonds = () =>
  [2, 6, 10].map((z, i) => newPond(`o${i + 1}`, i + 1, [{ x: -0.7, z }, { x: 0.7, z }, { x: 0.7, z: z + 3 }, { x: -0.7, z: z + 3 }]))

/** 6 lines: a fence round the three sides away from the house, and hedges, walls and a picket fence just inside it. */
function stressLines(): Line[] {
  const [x, z] = [WIDTH / 2, LENGTH / 2]
  const side = (type: LineType, n: number, at: number, from: number, to: number): Line =>
    newLine(type, `l${n}`, n, [{ x: at, z: from }, { x: at, z: to }], false)
  const picket = side('fence', 4, -x + 0.5, 6, 13)
  return [
    newLine('fence', 'l1', 1, [{ x: -x, z: -z }, { x: -x, z }, { x, z }, { x, z: -z }], false),
    side('hedge', 2, -x + 0.5, -11, -3),
    side('wall', 3, -x + 0.5, -2, 5),
    picket.type === 'fence' ? { ...picket, style: 'picket', height: 0.9 } : picket,
    side('hedge', 5, x - 0.5, -11, 0),
    side('wall', 6, x - 0.5, 1, 13)
  ]
}

/**
 * A 40 x 30 m plot with the default house, 40 drawn areas, 3 ponds, 6 lines, 300 mixed items (a grid of furniture and a strip of larger structures) and 2,000 plants of mixed forms, for the
 * performance check. Every object is valid (no conflicts), and the area around the walk start stays clear.
 */
export function stressDesign(): Design {
  const boundary = rectangle(WIDTH, LENGTH)
  const objects: GardenObject[] = []

  // Items: 20 columns by 15 rows of 1.8 x 1.4 m cells, with a gap in the middle for the walker. The types cycle in grid
  // order, until only the strip's items are left to place; parasol canopies may overlap their neighbours, as only the
  // pole is solid.
  const items: Item[] = []
  const gridItems = ITEMS - STRIP_ITEMS
  for (let i = 0; i < COLS && items.length < gridItems; i++) {
    const x = i < COLS / 2 ? -18 + 1.8 * i : 1.8 + 1.8 * (i - COLS / 2)
    for (let j = 0; j < ROWS && items.length < gridItems; j++) {
      const k = items.length
      items.push(newItem(ITEM_TYPES[k % ITEM_TYPES.length], `i${k + 1}`, k + 1, { x, z: -9.8 + 1.4 * j }))
    }
  }
  // The larger items stand in two rows beyond the grid, left to right, jumping the centre lane. Summerhouses and
  // pergolas are shortened to 2 m deep to fit the strip.
  for (const row of STRIP_ROWS) {
    let left = -18.6
    for (const type of row.types) {
      const k = items.length
      const item = newItem(type, `i${k + 1}`, k + 1, { x: 0, z: row.z })
      if (type === 'summerhouse' || type === 'pergola') item.depth = 2
      if (left < LANE + STRIP_GAP && left + item.width > -(LANE + STRIP_GAP)) left = LANE + STRIP_GAP
      item.position.x = left + item.width / 2
      left += item.width + STRIP_GAP
      items.push(item)
    }
  }
  objects.push(...items)

  // Plants keep clear of each item's whole rectangle, except a parasol's: they may stand under its canopy, clear of the pole.
  const keepOut = items.map((it) => {
    const [w, d] = it.type === 'parasol' ? [POLE_SIZE, POLE_SIZE] : [it.width, it.depth]
    return { x: it.position.x, z: it.position.z, hw: w / 2 + PLANT_CLEAR, hd: d / 2 + PLANT_CLEAR }
  })
  const blocked = (x: number, z: number) => keepOut.some((r) => Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd)

  const rand = rng(20261210)
  const startZ = -LENGTH / 2 + 0.5
  let n = 0
  while (n < PLANTS) {
    const x = (rand() - 0.5) * (WIDTH - 2)
    const z = (rand() - 0.5) * (LENGTH - 2)
    const height = 0.3 + rand() * 2.7
    const spread = 0.3 + rand() * 1.7
    if (Math.abs(x) < LANE || Math.hypot(x, z - startZ) < START_CLEAR || blocked(x, z)) continue
    n++
    const form = PLANT_FORMS_CYCLE[(n - 1) % PLANT_FORMS_CYCLE.length]
    const species = form === 'grass' ? [] : SPECIES_IDS.filter((s) => SPECIES[s].form === form)
    const plant = newPlant(`p${n}`, n, { x, z }, form)
    // Every real plant takes its turn; the grasses stay generic.
    const real = species.length > 0 ? species[Math.floor(n / 4) % species.length] : undefined
    objects.push({ ...plant, ...(real === undefined ? {} : { species: real }), height, spread, ...(real !== undefined && SPECIES[real].flat !== undefined ? { rotation: 0 } : {}) })
  }

  return {
    boundary,
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0 },
    terraces: [],
    house: defaultHouse(boundary),
    areas: stressAreas(),
    ponds: stressPonds(),
    lines: stressLines(),
    objects
  }
}
