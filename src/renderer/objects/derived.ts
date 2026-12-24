import { deriveEdges, type DerivedEdges } from '../terrain/edges'
import { areasInTheWay } from '../areas/rules'
import type { Area } from '../areas/types'
import { linesInTheWay } from '../lines/rules'
import type { Line } from '../lines/types'
import { pondsInTheWay } from '../ponds/rules'
import type { Design, Ground, Terrain } from '../terrain/types'
import type { GardenObject } from './types'
import { objectsInTheWay } from './placement'

/*
 * Shared one-entry caches for what several parts of the app derive from the current design (the scene meshes, the
 * panels and the store's "in the way" notice). Keyed by the identity of the fields they read, which the store
 * replaces on every change, so every consumer of one design state shares a single computation.
 */

type EdgesKey = Pick<Terrain, 'boundary' | 'existing' | 'terraces' | 'house'>
let lastEdges: { key: EdgesKey; edges: DerivedEdges } | null = null

const sameEdgesKey = (a: EdgesKey, b: EdgesKey): boolean =>
  a.boundary === b.boundary && a.existing === b.existing && a.terraces === b.terraces && a.house === b.house

/** deriveEdges(terrain), reused while the boundary, existing ground, terraces and house are unchanged. */
export function edgesFor(terrain: Terrain): DerivedEdges {
  if (lastEdges === null || !sameEdgesKey(lastEdges.key, terrain)) {
    const { boundary, existing, terraces, house } = terrain
    lastEdges = { key: { boundary, existing, terraces, house }, edges: deriveEdges(terrain) }
  }
  return lastEdges.edges
}

type Decks = Pick<Ground, 'areas' | 'ponds'>
const sameDecks = (a: Decks, b: Decks): boolean => a.areas === b.areas && a.ponds === b.ponds

let lastInTheWay: { key: EdgesKey & Decks; objects: GardenObject[]; ids: Set<string> } | null = null

/** Ids of the objects on a wall or step flight or over water, reused until the terrain (not its ground type), the areas, the ponds or the objects change. */
export function inTheWayFor(design: Omit<Design, 'lines'>): Set<string> {
  if (lastInTheWay === null || !sameEdgesKey(lastInTheWay.key, design) || !sameDecks(lastInTheWay.key, design) || lastInTheWay.objects !== design.objects) {
    const { boundary, existing, terraces, house, areas, ponds } = design
    lastInTheWay = {
      key: { boundary, existing, terraces, house, areas, ponds },
      objects: design.objects,
      ids: new Set(objectsInTheWay(design, edgesFor(design)))
    }
  }
  return lastInTheWay.ids
}

let lastAreasInTheWay: { key: EdgesKey; areas: Area[]; ids: Set<string> } | null = null

/** Ids of the areas crossing a terrace edge or lying on steps, reused until the terrain or the areas change. */
export function areasInTheWayFor(ground: Ground): Set<string> {
  if (lastAreasInTheWay === null || !sameEdgesKey(lastAreasInTheWay.key, ground) || lastAreasInTheWay.areas !== ground.areas) {
    const { boundary, existing, terraces, house, areas } = ground
    lastAreasInTheWay = { key: { boundary, existing, terraces, house }, areas, ids: new Set(areasInTheWay(ground, edgesFor(ground))) }
  }
  return lastAreasInTheWay.ids
}

let lastLinesInTheWay: { key: EdgesKey & Decks; lines: Line[]; ids: Set<string> } | null = null

/** Ids of the fences, walls and hedges standing on steps or over water, reused until the ground or the lines change. */
export function linesInTheWayFor(design: Omit<Design, 'objects'>): Set<string> {
  if (lastLinesInTheWay === null || !sameEdgesKey(lastLinesInTheWay.key, design) || !sameDecks(lastLinesInTheWay.key, design) || lastLinesInTheWay.lines !== design.lines) {
    const { boundary, existing, terraces, house, areas, ponds, lines } = design
    lastLinesInTheWay = { key: { boundary, existing, terraces, house, areas, ponds }, lines, ids: new Set(linesInTheWay(design, edgesFor(design))) }
  }
  return lastLinesInTheWay.ids
}

/** Ids of the ponds a terrain change has left across a terrace edge, on a wall or on steps. Each pond's shape is cached. */
export function pondsInTheWayFor(ground: Omit<Ground, 'areas'>): Set<string> {
  return new Set(ground.ponds.length === 0 ? [] : pondsInTheWay(ground, edgesFor(ground)))
}
