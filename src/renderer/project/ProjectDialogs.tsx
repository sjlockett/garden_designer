import { useEffect, useRef, type ReactNode } from 'react'
import { answer, useProjectStore, type Question } from './project'

const SHORTCUTS: [string, [string, string][]][] = [
  ['Garden files', [['Ctrl+N', 'New garden'], ['Ctrl+O', 'Open'], ['Ctrl+S', 'Save'], ['Ctrl+Shift+S', 'Save as']]],
  ['Editing', [['Ctrl+Z', 'Undo'], ['Ctrl+Y', 'Redo'], ['Ctrl+D', 'Duplicate'], ['Delete', 'Delete the selected thing'], ['M', 'Tape measure'], ['Esc', 'Stop or deselect']]],
  ['Drawing', [['Click', 'Place a corner'], ['Enter', 'Finish'], ['Backspace', 'Remove the last corner'], ['Esc', 'Cancel']]],
  ['Views', [['T', 'Top view or 3D view'], ['W', 'Walk around'], ['WASD or arrows', 'Walk'], ['Shift', 'Hurry'], ['Esc', 'Leave walk mode']]]
]

function Shortcuts() {
  return (
    <div className="shortcuts">
      {SHORTCUTS.map(([title, keys]) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>
            {keys.map(([key, what]) => (
              <div key={key}>
                <dt>
                  <kbd>{key}</kbd>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

const when = (time: number): string => new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

function button(label: string, a: 'yes' | 'no' | 'cancel', main = false): ReactNode {
  return (
    <button type="button" className={main ? 'active' : ''} data-testid={`answer-${a}`} onClick={() => answer(a)}>
      {label}
    </button>
  )
}

function content(q: Question): ReactNode {
  switch (q.kind) {
    case 'unsaved':
      return (
        <>
          <p>Save the changes to “{q.name}”?</p>
          <div className="modal-actions">
            {button('Cancel', 'cancel')}
            {button('Don’t save', 'no')}
            {button('Save', 'yes', true)}
          </div>
        </>
      )
    case 'recovery':
      return (
        <>
          <p>
            Garden Designer closed before your changes to “{q.name}” were saved. A safety copy from {when(q.savedAt)} is available. Restore it?
          </p>
          <div className="modal-actions">
            {button('Don’t restore', 'no')}
            {button('Restore', 'yes', true)}
          </div>
        </>
      )
    case 'message':
      return (
        <>
          <p>{q.text}</p>
          <div className="modal-actions">{button('OK', 'cancel', true)}</div>
        </>
      )
    case 'shortcuts':
      return (
        <>
          <h2>Keyboard shortcuts</h2>
          <Shortcuts />
          <div className="modal-actions">{button('Close', 'cancel', true)}</div>
        </>
      )
  }
}

/** The one dialog about files. The browser keeps the keyboard and mouse inside it. */
export function ProjectDialogs() {
  const question = useProjectStore((s) => s.question)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (question === null || d === null || d.open) return
    d.showModal()
    // Enter gives the main answer; the browser would pick the first button.
    d.querySelector<HTMLElement>('button.active')?.focus()
  }, [question])

  if (question === null) return null
  // Recovered work must not be turned down by a stray Esc.
  const closedby = question.kind === 'recovery' ? 'none' : 'closerequest'
  return (
    <dialog key={question.kind} ref={dialog} className={`modal ${question.kind}`} data-testid="project-dialog" {...{ closedby }} onClose={() => answer('cancel')}>
      {content(question)}
    </dialog>
  )
}
