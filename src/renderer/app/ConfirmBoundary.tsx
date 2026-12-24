import { useEffect } from 'react'
import { usePlotStore } from '../state/plotStore'

export function ConfirmBoundary() {
  const pending = usePlotStore((s) => s.pendingBoundary)
  const { confirmBoundary, cancelBoundary } = usePlotStore.getState()

  useEffect(() => {
    if (!pending) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') usePlotStore.getState().cancelBoundary()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending])

  if (!pending) return null
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" data-testid="boundary-dialog">
        <p>
          This {[pending.replaces ? 'replaces the shape of your plot' : '', pending.removes.length > 0 ? `removes ${pending.removes.join(' and ')}` : ''].filter(Boolean).join(' and ')}.
          Continue?
        </p>
        <div className="modal-actions">
          <button type="button" data-testid="cancel-boundary" onClick={cancelBoundary}>
            Cancel
          </button>
          <button type="button" className="active" data-testid="confirm-boundary" onClick={confirmBoundary}>
            {pending.removes.length > 0 ? 'Remove and continue' : 'Replace the plot'}
          </button>
        </div>
      </div>
    </div>
  )
}
