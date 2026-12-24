import { pondShape } from '../ponds/shape'
import { usePlotStore } from '../state/plotStore'
import { OutlineHandles } from './OutlineHandles'
import { EDGING_LIFT } from './pondMesh'
import { useEdges, useTerrain } from './useDesign'

/** Corner handles on the selected pond; drag one to reshape it. */
export function PondHandles() {
  const pond = usePlotStore((s) => s.ponds.find((o) => o.id === s.selectedPondId) ?? null)
  const terrain = useTerrain()
  const edges = useEdges()
  if (pond === null) return null
  const { groundAt } = pondShape(terrain, edges, pond)
  return (
    <OutlineHandles
      key={pond.id}
      id={pond.id}
      outline={pond.outline}
      heightAt={(p) => groundAt(p) + EDGING_LIFT}
      onCommit={(outline) => usePlotStore.getState().setPondOutline(pond.id, outline)}
    />
  )
}
