import { useMemo } from 'react'
import { areaBase, areaEdgeHeight } from '../areas/heights'
import { usePlotStore } from '../state/plotStore'
import { OutlineHandles } from './OutlineHandles'
import { useEdges, useTerrain } from './useDesign'

/** Corner handles on the selected area; drag one to reshape it. */
export function AreaHandles() {
  const area = usePlotStore((s) => s.areas.find((a) => a.id === s.selectedAreaId) ?? null)
  const terrain = useTerrain()
  const edges = useEdges()
  const base = useMemo(() => area && areaBase(terrain, edges, area.outline), [terrain, edges, area])
  if (area === null || base === null) return null
  return (
    <OutlineHandles
      key={area.id}
      id={area.id}
      outline={area.outline}
      heightAt={(p) => areaEdgeHeight(base, area, p)}
      onCommit={(outline) => usePlotStore.getState().setAreaOutline(area.id, outline)}
    />
  )
}
