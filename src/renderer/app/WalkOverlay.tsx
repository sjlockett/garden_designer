import { useEffect, useState } from 'react'
import { usePlotStore } from '../state/plotStore'

/** Walk-mode controls, plus a way back in (click) or out (button) whenever the mouse isn't captured. */
export function WalkOverlay() {
  const [locked, setLocked] = useState(() => document.pointerLockElement !== null)

  useEffect(() => {
    const onChange = (): void => setLocked(document.pointerLockElement !== null)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  return (
    <div className="walk-overlay" data-testid="walk-overlay">
      {!locked && (
        <div className="walk-prompt">
          <span data-testid="walk-prompt">Click to look around</span>
          <button type="button" data-testid="walk-leave" onClick={() => usePlotStore.getState().leaveWalk()}>
            Leave walk mode
          </button>
        </div>
      )}
      <div className="hint">WASD / arrows to walk · Shift to hurry · Esc to leave</div>
    </div>
  )
}
