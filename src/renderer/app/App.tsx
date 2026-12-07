import { useEffect, useState } from 'react'
import { GardenScene } from '../scene/GardenScene'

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
      <header className="toolbar">
        <span className="brand">Garden Designer</span>
        {version && <span className="version">v{version}</span>}
      </header>
      <main className="viewport" data-testid="viewport">
        <GardenScene />
        <div className="hint">Left-drag to orbit · Right-drag to pan · Scroll to zoom · Grid: 1 m</div>
      </main>
    </div>
  )
}
