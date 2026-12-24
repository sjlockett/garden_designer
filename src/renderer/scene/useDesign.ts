import { useMemo } from 'react'
import { edgesFor } from '../objects/derived'
import { usePlotStore } from '../state/plotStore'
import type { DerivedEdges } from '../terrain/edges'
import type { Design, Ground, Terrain } from '../terrain/types'

/**
 * The design without its areas and objects. Use this (not useDesign) for anything built from the ground, walls, steps or house,
 * so area and object edits do not rebuild it. Selects fields individually: designOf(state) returns a new object every call.
 */
export function useTerrain(): Terrain {
  const boundary = usePlotStore((s) => s.boundary)
  const groundType = usePlotStore((s) => s.groundType)
  const existing = usePlotStore((s) => s.existing)
  const terraces = usePlotStore((s) => s.terraces)
  const house = usePlotStore((s) => s.house)
  return useMemo(() => ({ boundary, groundType, existing, terraces, house }), [boundary, groundType, existing, terraces, house])
}

/** The terrain with its drawn areas: what plants and items stand on. */
export function useGround(): Ground {
  const terrain = useTerrain()
  const areas = usePlotStore((s) => s.areas)
  return useMemo(() => ({ ...terrain, areas }), [terrain, areas])
}

/** The current design, areas and objects included. */
export function useDesign(): Design {
  const ground = useGround()
  const objects = usePlotStore((s) => s.objects)
  return useMemo(() => ({ ...ground, objects }), [ground, objects])
}

/** The walls and step flights of the current terrain, derived once per terrain change and shared by all users. */
export function useEdges(): DerivedEdges {
  const terrain = useTerrain()
  return useMemo(() => edgesFor(terrain), [terrain])
}
