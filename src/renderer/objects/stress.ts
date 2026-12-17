import { rectangle } from '../plot/geometry'
import { defaultHouse } from '../house/house'
import type { Design } from '../terrain/types'
import { newItem, POLE_SIZE } from './items'
import { newPlant } from './plant'
import type { GardenObject, Item, ItemType, PlantForm } from './types'

const WIDTH = 40
const LENGTH = 30
const COLS = 20
const ROWS = 15
const PLANTS = 2000
/** Nothing stands within this distance of the walk start (just outside the back door). */
const START_CLEAR = 3.5
/** A lane this wide (half-width) stays clear of plants down the middle, so the walker has somewhere to go. */
const LANE = 1.2
/** Plants keep at least this far outside an item's rectangle. */
const PLANT_CLEAR = 0.15
const ITEM_TYPES: ItemType[] = ['bench', 'table', 'chair', 'parasol']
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

/**
 * A 40 x 30 m plot with the default house, 300 mixed items in a grid and 2,000 plants of mixed forms, for the
 * performance check. Every object is valid (no conflicts), and the area around the walk start stays clear.
 */
export function stressDesign(): Design {
  const boundary = rectangle(WIDTH, LENGTH)
  const objects: GardenObject[] = []

  // Items: 20 columns by 15 rows of 1.8 x 1.4 m cells, with a gap in the middle for the walker. The types cycle in grid
  // order; parasol canopies may overlap their neighbours, as only the pole is solid.
  const items: Item[] = []
  for (let i = 0; i < COLS; i++) {
    const x = i < COLS / 2 ? -18 + 1.8 * i : 1.8 + 1.8 * (i - COLS / 2)
    for (let j = 0; j < ROWS; j++) {
      const k = items.length
      items.push(newItem(ITEM_TYPES[k % ITEM_TYPES.length], `i${k + 1}`, k + 1, { x, z: -9.8 + 1.4 * j }))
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
    objects.push({ ...newPlant(`p${n}`, n, { x, z }, PLANT_FORMS_CYCLE[(n - 1) % PLANT_FORMS_CYCLE.length]), height, spread })
  }

  return {
    boundary,
    groundType: 'lawn',
    existing: { atHouse: -0.15, fall: 0 },
    terraces: [],
    house: defaultHouse(boundary),
    objects
  }
}
