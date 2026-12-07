import { useRef, useState, type KeyboardEvent } from 'react'
import { formatLength, parseLength } from '../units/units'

/**
 * Length input that applies on Enter / blur and cancels on Escape.
 * Only commits when the user actually changed the text, so tabbing through a
 * rounded value ("1.12 m" for 1.118 m) never nudges the plot.
 * Shows an error and restores the value if the text is not a length or the change is rejected.
 */
export function LengthInput(props: {
  value: number
  onCommit: (metres: number) => boolean
  testId: string
  errorTitle?: string
}) {
  const shown = formatLength(props.value)
  const [text, setText] = useState(shown)
  const [error, setError] = useState(false)
  const cancelled = useRef(false)

  const restore = () => setText(shown)

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    if (text.trim() === shown) {
      restore()
      return
    }
    const metres = parseLength(text)
    const ok = metres !== null && props.onCommit(metres)
    setError(!ok)
    if (!ok) restore()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      cancelled.current = true
      restore()
      setError(false)
      e.currentTarget.blur()
    }
  }

  return (
    <input
      className={error ? 'invalid' : ''}
      value={text}
      data-testid={props.testId}
      title={error ? (props.errorTitle ?? 'That length would not make a valid plot shape') : undefined}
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
