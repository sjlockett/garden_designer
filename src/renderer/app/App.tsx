import { useEffect, useState } from 'react'
import { GardenScene } from '../scene/GardenScene'
import { usePlotStore } from '../state/plotStore'
import { PlotPanel } from './PlotPanel'
import { Toolbar } from './Toolbar'

function ViewHint() {
  const view = usePlotStore((s) => s.view)
  const drawing = usePlotStore((s) => s.mode === 'draw-plot')
  const camera =
    view === 'top'
      ? 'Drag to pan · Scroll to zoom · T for 3D view'
      : 'Left-drag to orbit · Right-drag to pan · Scroll to zoom · T for top view'
  return <div className="hint">{drawing ? `Click to place corners · ${camera}` : `${camera} · Grid: 1 m`}</div>
}

export function App() {
  const [version, setVersion] = useState<string>('')

  useEffect(() => {
    window.gardenApi
      ?.getVersion()
      .then(setVersion)
      .catch(() => setVersion(''))
  }, [])

  return (
    <div className="app">
      <Toolbar version={version} />
      <div className="workspace">
        <main className="viewport" data-testid="viewport">
          <GardenScene />
          <ViewHint />
        </main>
        <PlotPanel />
      </div>
    </div>
  )
}
