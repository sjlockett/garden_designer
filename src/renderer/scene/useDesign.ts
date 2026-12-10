import { useMemo } from 'react'
import { usePlotStore } from '../state/plotStore'
import type { Design } from '../terrain/types'

/** The current design. Selects fields individually: designOf(state) returns a new object every call. */
export function useDesign(): Design {
  const boundary = usePlotStore((s) => s.boundary)
  const groundType = usePlotStore((s) => s.groundType)
  const existing = usePlotStore((s) => s.existing)
  const terraces = usePlotStore((s) => s.terraces)
  const house = usePlotStore((s) => s.house)
  const objects = usePlotStore((s) => s.objects)
  return useMemo(
    () => ({ boundary, groundType, existing, terraces, house, objects }),
    [boundary, groundType, existing, terraces, house, objects]
  )
}
