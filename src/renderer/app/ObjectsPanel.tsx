import { useRef, useState, type KeyboardEvent } from 'react'
import { usePlotStore } from '../state/plotStore'
import type { GardenObject, ObjectKind } from '../objects/types'
import { LengthInput } from './LengthInput'

const NOT_ACCEPTED = 'That value was not accepted'

/** A number in degrees that applies on Enter / blur and cancels on Escape, like LengthInput. */
function DegreesInput(props: { value: number; onCommit: (degrees: number) => boolean; testId: string }) {
  const shown = String(Math.round(props.value * 100) / 100)
  const [text, setText] = useState(shown)
  const [error, setError] = useState(false)
  const cancelled = useRef(false)

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    if (text.trim() === shown) {
      setText(shown)
      return
    }
    const n = text.trim() === '' ? NaN : Number(text)
    const ok = Number.isFinite(n) && props.onCommit(n)
    setError(!ok)
    if (!ok) setText(shown)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
    else if (e.key === 'Escape') {
      cancelled.current = true
      setText(shown)
      setError(false)
      e.currentTarget.blur()
    }
  }

  return (
    <input
      className={error ? 'invalid' : ''}
      value={text}
      inputMode="decimal"
      data-testid={props.testId}
      title={error ? NOT_ACCEPTED : undefined}
      onChange={(e) => {
        setText(e.target.value)
        setError(false)
      }}
      onFocus={() => {
        cancelled.current = false
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}

function PlaceButton({ kind, label }: { kind: ObjectKind; label: string }) {
  const pressed = usePlotStore((s) => s.mode === 'place' && s.placeKind === kind)
  return (
    <button
      type="button"
      data-testid={`place-${kind}`}
      aria-pressed={pressed}
      className={pressed ? 'active' : ''}
      onClick={() => (pressed ? usePlotStore.getState().stopPlacing() : usePlotStore.getState().startPlacing(kind))}
    >
      {label}
    </button>
  )
}

function ObjectFields({ object }: { object: GardenObject }) {
  const { moveObject, setBenchRotation, updatePlant, updateBench, duplicateObject, deleteObject } = usePlotStore.getState()
  const { id, position } = object
  return (
    <section className="panel-section">
      <label className="field">
        Name
        <input
          key={`${id}-name`}
          value={object.name}
          data-testid="object-name"
          onChange={(e) => usePlotStore.getState().renameObject(id, e.target.value)}
          onBlur={() => usePlotStore.getState().endGroup()}
        />
      </label>
      <label className="field">
        X
        <LengthInput
          key={`${id}-x-${position.x}`}
          value={position.x}
          testId="object-x"
          errorTitle={NOT_ACCEPTED}
          onCommit={(m) => moveObject(id, { x: m, z: position.z }, { snap: false })}
        />
      </label>
      <label className="field">
        Z
        <LengthInput
          key={`${id}-z-${position.z}`}
          value={position.z}
          testId="object-z"
          errorTitle={NOT_ACCEPTED}
          onCommit={(m) => moveObject(id, { x: position.x, z: m }, { snap: false })}
        />
      </label>
      {object.kind === 'bench' ? (
        <>
          <label className="field">
            Rotation (°)
            <DegreesInput
              key={`${id}-rot-${object.rotation}`}
              value={object.rotation}
              testId="object-rotation"
              onCommit={(d) => setBenchRotation(id, d)}
            />
          </label>
          <label className="field">
            Length
            <LengthInput
              key={`${id}-len-${object.length}`}
              value={object.length}
              testId="bench-length"
              errorTitle={NOT_ACCEPTED}
              onCommit={(m) => updateBench(id, { length: m })}
            />
          </label>
        </>
      ) : (
        <>
          <label className="field">
            Height
            <LengthInput
              key={`${id}-h-${object.height}`}
              value={object.height}
              testId="plant-height"
              errorTitle={NOT_ACCEPTED}
              onCommit={(m) => updatePlant(id, { height: m })}
            />
          </label>
          <label className="field">
            Spread
            <LengthInput
              key={`${id}-s-${object.spread}`}
              value={object.spread}
              testId="plant-spread"
              errorTitle={NOT_ACCEPTED}
              onCommit={(m) => updatePlant(id, { spread: m })}
            />
          </label>
        </>
      )}
      <div className="row">
        <button type="button" data-testid="duplicate-object" onClick={() => duplicateObject(id)}>
          Duplicate
        </button>
        <button type="button" data-testid="delete-object" onClick={() => deleteObject(id)}>
          Delete
        </button>
      </div>
    </section>
  )
}

export function ObjectsPanel() {
  const selected = usePlotStore((s) => s.objects.find((o) => o.id === s.selectedObjectId) ?? null)
  return (
    <>
      <section className="panel-section">
        <div className="row">
          <PlaceButton kind="plant" label="Plant" />
          <PlaceButton kind="bench" label="Bench" />
        </div>
      </section>
      {selected && <ObjectFields object={selected} />}
    </>
  )
}
