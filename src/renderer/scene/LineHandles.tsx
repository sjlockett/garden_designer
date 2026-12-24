import { heightAt } from '../terrain/height'
import { usePlotStore } from '../state/plotStore'
import { OutlineHandles } from './OutlineHandles'
import { useTerrain } from './useDesign'

/** Handles on the points of the selected fence, wall or hedge, on the ground; drag one to reshape it. */
export function LineHandles() {
  const line = usePlotStore((s) => s.lines.find((l) => l.id === s.selectedLineId) ?? null)
  const terrain = useTerrain()
  if (line === null) return null
  return (
    <OutlineHandles
      key={line.id}
      id={line.id}
      outline={line.points}
      closed={line.closed}
      heightAt={(p) => heightAt(terrain, p)}
      onCommit={(points) => usePlotStore.getState().setLinePoints(line.id, points)}
    />
  )
}
