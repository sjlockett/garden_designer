import { deriveEdges, type DerivedEdges } from '../terrain/edges'
import { areasInTheWay } from '../areas/rules'
import type { Area } from '../areas/types'
import { linesInTheWay } from '../lines/rules'
import type { Line } from '../lines/types'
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

let lastInTheWay: { key: EdgesKey; objects: GardenObject[]; ids: Set<string> } | null = null

/** Ids of the objects on a wall or step flight, reused until the terrain (not its ground type) or the objects change. */
export function inTheWayFor(design: Omit<Design, 'lines'>): Set<string> {
  if (lastInTheWay === null || !sameEdgesKey(lastInTheWay.key, design) || lastInTheWay.objects !== design.objects) {
    const { boundary, existing, terraces, house } = design
    lastInTheWay = {
      key: { boundary, existing, terraces, house },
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

let lastLinesInTheWay: { key: EdgesKey; lines: Line[]; ids: Set<string> } | null = null

/** Ids of the fences, walls and hedges standing on steps, reused until the terrain or the lines change. */
export function linesInTheWayFor(design: Omit<Design, 'areas' | 'objects'>): Set<string> {
  if (lastLinesInTheWay === null || !sameEdgesKey(lastLinesInTheWay.key, design) || lastLinesInTheWay.lines !== design.lines) {
    const { boundary, existing, terraces, house, lines } = design
    lastLinesInTheWay = { key: { boundary, existing, terraces, house }, lines, ids: new Set(linesInTheWay(design, edgesFor(design))) }
  }
  return lastLinesInTheWay.ids
}
