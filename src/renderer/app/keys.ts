/** True when a key event comes from a text field, or a dialog is open, so global shortcuts must not fire. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (document.querySelector('dialog[open]') !== null) return true
  // A slider takes no typing: the shortcuts go on working after one is moved.
  if (target instanceof HTMLInputElement && target.type === 'range') return false
  return (
    target instanceof HTMLElement &&
    (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
  )
}
