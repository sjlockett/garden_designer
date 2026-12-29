import { useEffect, useState } from 'react'
import { usePlotStore } from '../state/plotStore'
import { GroundPanel } from './GroundPanel'
import { HousePanel } from './HousePanel'
import { ObjectsPanel } from './ObjectsPanel'
import { PlotPanel } from './PlotPanel'

type Tab = 'plot' | 'ground' | 'house' | 'objects'

const TABS: { id: Tab; label: string }[] = [
  { id: 'plot', label: 'Plot' },
  { id: 'ground', label: 'Ground' },
  { id: 'house', label: 'House' },
  { id: 'objects', label: 'Objects' }
]

function Notice() {
  const notice = usePlotStore((s) => s.notice)
  const setNotice = usePlotStore((s) => s.setNotice)
  if (!notice) return null
  return (
    <div className="notice" data-testid="notice" role="status">
      <span>{notice}</span>
      <button type="button" className="dismiss" aria-label="Dismiss" onClick={() => setNotice(null)}>
        ×
      </button>
    </div>
  )
}

export function SidePanel() {
  const [tab, setTab] = useState<Tab>('plot')
  const mode = usePlotStore((s) => s.mode)
  const walking = usePlotStore((s) => s.view === 'walk')
  const selectedObjectId = usePlotStore((s) => s.selectedObjectId)
  const selectedAreaId = usePlotStore((s) => s.selectedAreaId)
  const selectedLineId = usePlotStore((s) => s.selectedLineId)
  const selectedPondId = usePlotStore((s) => s.selectedPondId)
  const selectedOpeningId = usePlotStore((s) => s.selectedOpeningId)
  const selectedTerraceId = usePlotStore((s) => s.selectedTerraceId)

  // Starting a drawing shows the panel that explains it.
  useEffect(() => {
    if (mode === 'draw-plot') setTab('plot')
    else if (mode === 'draw-terrace') setTab('ground')
  }, [mode])

  // Placing or selecting an object, or drawing or selecting an area, line or pond, shows the objects panel.
  useEffect(() => {
    const selected = [selectedObjectId, selectedAreaId, selectedLineId, selectedPondId].some((id) => id !== null)
    if (selected || ['place', 'draw-area', 'draw-line', 'draw-pond'].includes(mode)) setTab('objects')
  }, [mode, selectedObjectId, selectedAreaId, selectedLineId, selectedPondId])

  // Selecting a terrace (e.g. clicking it in the scene) shows the ground panel that edits it.
  useEffect(() => {
    if (selectedTerraceId !== null) setTab('ground')
  }, [selectedTerraceId])

  useEffect(() => {
    if (selectedOpeningId !== null) setTab('house')
  }, [selectedOpeningId])

  const showTab = (next: Tab) => {
    if (next !== 'objects') usePlotStore.getState().stopPlacing()
    setTab(next)
  }

  return (
    <aside className="panel" inert={walking}>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'active' : ''}
            data-testid={`tab-${t.id}`}
            onClick={() => showTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Notice />
      {tab === 'plot' && <PlotPanel />}
      {tab === 'ground' && <GroundPanel />}
      {tab === 'house' && <HousePanel />}
      {tab === 'objects' && <ObjectsPanel />}
    </aside>
  )
}
