import { useEffect, useRef } from 'react'
import { edgeLengths } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import type { Opening } from '../terrain/types'
import { LengthInput } from './LengthInput'

const NOT_ACCEPTED = 'That size was not accepted'

function OpeningRow({ opening, removable }: { opening: Opening; removable: boolean }) {
  const selected = usePlotStore((s) => s.selectedOpeningId === opening.id)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  const { updateOpening, removeOpening } = usePlotStore.getState()
  const window = opening.kind === 'window'
  const field = (key: 'offset' | 'width' | 'height' | 'sill', label: string) => (
    <label>
      {label}
      <LengthInput
        key={`${key}-${opening[key]}`}
        value={opening[key]}
        testId={`opening-${opening.id}-${key}`}
        errorTitle={NOT_ACCEPTED}
        onCommit={(m) => updateOpening(opening.id, { [key]: m })}
      />
    </label>
  )
  return (
    <div ref={ref} className={selected ? 'flight selected' : 'flight'} data-testid={`opening-${opening.id}`}>
      <div className="flight-head">
        <strong>{window ? 'Window' : 'Door'}</strong>
        {removable && (
          <button type="button" aria-label={window ? 'Remove window' : 'Remove door'} onClick={() => removeOpening(opening.id)}>
            Remove
          </button>
        )}
      </div>
      <div className="row">
        {field('offset', 'Offset')}
        {field('width', 'Width')}
      </div>
      <div className="row">
        {field('height', 'Height')}
        {window && field('sill', 'Sill')}
      </div>
    </div>
  )
}

export function HousePanel() {
  const house = usePlotStore((s) => s.house)
  const boundary = usePlotStore((s) => s.boundary)
  const { setHouse, addOpening } = usePlotStore.getState()
  const doors = house.openings.filter((o) => o.kind === 'door').length
  const count = edgeLengths(boundary).length

  const field = (key: 'width' | 'offset' | 'depth' | 'height', label: string) => (
    <label className="field">
      {label}
      <LengthInput
        key={`${key}-${house[key]}`}
        value={house[key]}
        testId={`house-${key}`}
        errorTitle={NOT_ACCEPTED}
        onCommit={(m) => setHouse({ [key]: m })}
      />
    </label>
  )

  return (
    <>
      <section className="panel-section">
        <label className="field">
          Edge
          <select
            value={house.edgeIndex}
            data-testid="house-edge"
            onChange={(e) => setHouse({ edgeIndex: Number(e.target.value) })}
          >
            {Array.from({ length: count }, (_, i) => (
              <option key={i} value={i}>
                Edge {i + 1}
              </option>
            ))}
          </select>
        </label>
        {field('width', 'Width')}
        {field('offset', 'Offset')}
        {field('depth', 'Depth')}
        {field('height', 'Height')}
      </section>

      <section className="panel-section">
        <h3>Doors and windows</h3>
        <p className="note">In the 3D view, drag a door or window to move it on the wall.</p>
        {house.openings.map((o) => (
          <OpeningRow key={o.id} opening={o} removable={o.kind === 'window' || doors > 1} />
        ))}
        <button type="button" data-testid="add-door" onClick={() => addOpening('door')}>
          Add door
        </button>{' '}
        <button type="button" data-testid="add-window" onClick={() => addOpening('window')}>
          Add window
        </button>
      </section>
    </>
  )
}
