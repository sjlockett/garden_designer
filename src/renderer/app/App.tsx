import { useEffect, useState } from 'react'
import { GardenScene } from '../scene/GardenScene'
import { ProjectDialogs } from '../project/ProjectDialogs'
import { usePlotStore } from '../state/plotStore'
import { ConfirmBoundary } from './ConfirmBoundary'
import { SidePanel } from './SidePanel'
import { Toolbar } from './Toolbar'
import { WalkOverlay } from './WalkOverlay'

function ViewHint() {
  const view = usePlotStore((s) => s.view)
  const mode = usePlotStore((s) => s.mode)
  if (view === 'walk') return null
  const camera =
    view === 'top'
      ? 'Drag to pan · Scroll to zoom · T for 3D view'
      : 'Left-drag to orbit · Right-drag to pan · Scroll to zoom · T for top view'
  const lead = mode === 'draw-plot' ? 'Click to place corners' : mode === 'draw-terrace' ? 'Click to place terrace corners' : mode === 'draw-area' ? 'Click to place corners of the area' : mode === 'draw-line' ? 'Click to place points, Enter to finish' : mode === 'draw-pond' ? 'Click to place corners of the pond' : mode === 'measure' ? 'Click two points to measure, Esc to clear' : null
  return <div className="hint">{lead ? `${lead} · ${camera}` : `${camera} · Grid: 1 m`}</div>
}

export function App() {
  const [version, setVersion] = useState<string>('')
  const walking = usePlotStore((s) => s.view === 'walk')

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
          {walking && <WalkOverlay />}
        </main>
        <SidePanel />
      </div>
      <ConfirmBoundary />
      <ProjectDialogs />
    </div>
  )
}
