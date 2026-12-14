import { rectangle } from '../plot/geometry'
import { defaultHouse } from '../house/house'
import type { Design } from '../terrain/types'
import { newItem } from './items'
import { newPlant } from './plant'
import type { GardenObject } from './types'

const WIDTH = 40
const LENGTH = 30
const COLS = 20
const ROWS = 15
const PLANTS = 2000
/** Nothing stands within this distance of the walk start (just outside the back door). */
const START_CLEAR = 3.5
/** A lane this wide (half-width) stays clear of plants down the middle, so the walker has somewhere to go. */
const LANE = 1.2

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
 * A 40 x 30 m plot with the default house, 300 benches in a grid and 2,000 plants, for the performance check.
 * Every object is valid (no conflicts), and the area around the walk start stays clear.
 */
export function stressDesign(): Design {
  const boundary = rectangle(WIDTH, LENGTH)
  const objects: GardenObject[] = []

  // Benches: 20 columns by 15 rows, with a gap in the middle for the walker. Each is 1.5 x 0.6 m.
  const benches: { x: number; z: number }[] = []
  for (let i = 0; i < COLS; i++) {
    const x = i < COLS / 2 ? -18 + 1.8 * i : 1.8 + 1.8 * (i - COLS / 2)
    for (let j = 0; j < ROWS; j++) benches.push({ x, z: -9.8 + 1.4 * j })
  }
  benches.forEach((p, k) => objects.push(newItem('bench', `i${k + 1}`, k + 1, p)))

  const rand = rng(20261210)
  const startZ = -LENGTH / 2 + 0.5
  const insideBench = (x: number, z: number) => benches.some((b) => Math.abs(x - b.x) < 0.75 + 0.15 && Math.abs(z - b.z) < 0.3 + 0.15)
  let n = 0
  while (n < PLANTS) {
    const x = (rand() - 0.5) * (WIDTH - 2)
    const z = (rand() - 0.5) * (LENGTH - 2)
    const height = 0.3 + rand() * 2.7
    const spread = 0.3 + rand() * 1.7
    if (Math.abs(x) < LANE || Math.hypot(x, z - startZ) < START_CLEAR || insideBench(x, z)) continue
    n++
    objects.push({ ...newPlant(`p${n}`, n, { x, z }, 'shrub'), height, spread })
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
