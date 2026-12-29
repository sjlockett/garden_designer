import type { Point } from '../plot/geometry'
import type { Item, ItemType } from './types'

export type Range = readonly [number, number]
export type ItemSpec = {
  label: string
  group: 'furniture' | 'structure'
  size: { width: number; depth: number; height: number }
  editable: { width?: Range; depth?: Range; height?: Range }
  stands: 'legs' | 'base' | 'posts' | 'pole'
  round?: true
}

export const STRUCTURE_FLOOR = 0.1
export const POST_SIZE = 0.12
export const POLE_SIZE = 0.3
export const BENCH_SEAT = 0.45

const LEG_INSET_ALONG = 0.1
const LEG_INSET_ACROSS = 0.05
const ROUND_SIDES = 16

const structure = (width: number, depth: number, height: number): ItemSpec => ({
  label: '',
  group: 'structure',
  size: { width, depth, height },
  editable: { width: [1.2, 6], depth: [1, 5], height: [1.8, 3.5] },
  stands: 'base',
})

export const ITEM_SPECS: Record<ItemType, ItemSpec> = {
  bench: { label: 'Bench', group: 'furniture', size: { width: 1.5, depth: 0.6, height: 0.85 }, editable: { width: [0.8, 3] }, stands: 'legs' },
  table: {
    label: 'Table',
    group: 'furniture',
    size: { width: 1.6, depth: 0.9, height: 0.75 },
    editable: { width: [0.6, 3], depth: [0.6, 1.5] },
    stands: 'legs',
  },
  chair: { label: 'Chair', group: 'furniture', size: { width: 0.5, depth: 0.55, height: 0.9 }, editable: {}, stands: 'legs' },
  lounger: { label: 'Lounger', group: 'furniture', size: { width: 2.0, depth: 0.7, height: 0.4 }, editable: {}, stands: 'legs' },
  parasol: {
    label: 'Parasol',
    group: 'furniture',
    size: { width: 2.7, depth: 2.7, height: 2.4 },
    editable: { width: [1.8, 4] },
    stands: 'pole',
    round: true,
  },
  shed: { ...structure(2.4, 1.8, 2.3), label: 'Shed' },
  greenhouse: { ...structure(2.5, 1.9, 2.4), label: 'Greenhouse' },
  summerhouse: { ...structure(3.0, 2.5, 2.6), label: 'Summerhouse' },
  pergola: {
    label: 'Pergola',
    group: 'structure',
    size: { width: 3.0, depth: 3.0, height: 2.4 },
    editable: { width: [1.5, 6], depth: [1.5, 6], height: [2.1, 3] },
    stands: 'posts',
  },
}

export function newItem(type: ItemType, id: string, n: number, position: Point): Item {
  const { label, size } = ITEM_SPECS[type]
  return { id, name: `${label} ${n}`, kind: 'item', type, position, rotation: 0, ...size }
}

/** Unit vector along the item's width; rotation is in degrees. */
export function itemAlong(i: Pick<Item, 'rotation'>): Point {
  const t = (i.rotation * Math.PI) / 180
  return { x: Math.cos(t), z: -Math.sin(t) }
}

function at(i: Item, along: number, across: number): Point {
  const a = itemAlong(i)
  const cx = -a.z
  const cz = a.x
  return { x: i.position.x + a.x * along + cx * across, z: i.position.z + a.z * along + cz * across }
}

function rect(i: Item, l: number, d: number): Point[] {
  return [at(i, -l, -d), at(i, l, -d), at(i, l, d), at(i, -l, d)]
}

/** The four corners of the width x depth footprint, counter-clockwise from above. */
export function itemCorners(i: Item): Point[] {
  return rect(i, i.width / 2, i.depth / 2)
}

function square(i: Item, cAlong: number, cAcross: number, size: number): Point[] {
  const h = size / 2
  return [
    at(i, cAlong - h, cAcross - h),
    at(i, cAlong + h, cAcross - h),
    at(i, cAlong + h, cAcross + h),
    at(i, cAlong - h, cAcross + h),
  ]
}

/** Centres of the four pergola posts, each post square touching a corner. */
function postCentres(i: Item): Point[] {
  return rect(i, i.width / 2 - POST_SIZE / 2, i.depth / 2 - POST_SIZE / 2)
}

/** The parts of the item that block walking. */
export function solidFootprints(i: Item): Point[][] {
  const stands = ITEM_SPECS[i.type].stands
  if (stands === 'pole') return [square(i, 0, 0, POLE_SIZE)]
  if (stands === 'posts') {
    const l = i.width / 2 - POST_SIZE / 2
    const d = i.depth / 2 - POST_SIZE / 2
    return [[-l, -d], [l, -d], [l, d], [-l, d]].map(([a, c]) => square(i, a, c, POST_SIZE))
  }
  return [itemCorners(i)]
}

/** The whole area the item covers, used for placement conflicts. */
export function overallFootprint(i: Item): Point[] {
  if (!ITEM_SPECS[i.type].round) return itemCorners(i)
  const r = i.width / 2
  return Array.from({ length: ROUND_SIDES }, (_, k) => {
    const t = (k / ROUND_SIDES) * 2 * Math.PI
    return { x: i.position.x + r * Math.cos(t), z: i.position.z + r * Math.sin(t) }
  })
}

/** Points where the item touches the ground. */
export function supportPoints(i: Item): Point[] {
  switch (ITEM_SPECS[i.type].stands) {
    case 'legs':
      return rect(i, i.width / 2 - LEG_INSET_ALONG, i.depth / 2 - LEG_INSET_ACROSS)
    case 'base':
      return [...itemCorners(i), at(i, 0, 0)]
    case 'posts':
      return postCentres(i)
    case 'pole':
      return [at(i, 0, 0)]
  }
}
