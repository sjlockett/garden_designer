import { useMemo } from 'react'
import { edgesFor } from '../objects/derived'
import { usePlotStore } from '../state/plotStore'
import type { DerivedEdges } from '../terrain/edges'
import type { Design, Terrain } from '../terrain/types'

/**
 * The design without its objects. Use this (not useDesign) for anything built from the ground, walls, steps or house,
 * so object edits do not rebuild it. Selects fields individually: designOf(state) returns a new object every call.
 */
export function useTerrain(): Terrain {
  const boundary = usePlotStore((s) => s.boundary)
  const groundType = usePlotStore((s) => s.groundType)
  const existing = usePlotStore((s) => s.existing)
  const terraces = usePlotStore((s) => s.terraces)
  const house = usePlotStore((s) => s.house)
  return useMemo(() => ({ boundary, groundType, existing, terraces, house }), [boundary, groundType, existing, terraces, house])
}

/** The current design, objects included. */
export function useDesign(): Design {
  const terrain = useTerrain()
  const objects = usePlotStore((s) => s.objects)
  return useMemo(() => ({ ...terrain, objects }), [terrain, objects])
}

/** The walls and step flights of the current terrain, derived once per terrain change and shared by all users. */
export function useEdges(): DerivedEdges {
  const terrain = useTerrain()
  return useMemo(() => edgesFor(terrain), [terrain])
}
