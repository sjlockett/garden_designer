import { usePlotStore } from '../state/plotStore'
import type { TerraceError } from '../terrain/terraces'
import { OutlineHandles } from './OutlineHandles'

const REFUSALS: Record<TerraceError, string> = {
  'outside-plot': 'The terrace must be inside the plot.',
  overlaps: 'The terrace overlaps another terrace.',
  'invalid-shape': 'That shape is not valid.'
}

/** Corner handles on the selected terrace; drag one to reshape it. */
export function TerraceHandles() {
  const terrace = usePlotStore((s) => s.terraces.find((t) => t.id === s.selectedTerraceId) ?? null)
  if (!terrace) return null
  return (
    <OutlineHandles
      key={terrace.id}
      id={terrace.id}
      outline={terrace.outline}
      heightAt={() => terrace.height}
      onCommit={(outline) => {
        const error = usePlotStore.getState().setTerraceOutline(terrace.id, outline)
        if (error) usePlotStore.getState().setNotice(REFUSALS[error])
      }}
    />
  )
}
