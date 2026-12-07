// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LengthInput } from './LengthInput'

afterEach(cleanup)

function setup(value: number, accept = true) {
  const onCommit = vi.fn(() => accept)
  render(<LengthInput value={value} testId="len" onCommit={onCommit} />)
  return { onCommit, input: screen.getByTestId('len') as HTMLInputElement, user: userEvent.setup() }
}

describe('LengthInput', () => {
  it('does not commit when focused and left without typing (non-round value)', async () => {
    const { onCommit, input, user } = setup(1.118034)
    expect(input.value).toBe('1.12 m')
    await user.click(input)
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('does not commit when the text is retyped identically', async () => {
    const { onCommit, input, user } = setup(1.118034)
    await user.clear(input)
    await user.type(input, '1.12 m{Enter}')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('commits a changed length on Enter', async () => {
    const { onCommit, input, user } = setup(1.118034)
    await user.clear(input)
    await user.type(input, '250 cm{Enter}')
    expect(onCommit).toHaveBeenCalledWith(2.5)
  })

  it('Escape cancels the edit and restores the value', async () => {
    const { onCommit, input, user } = setup(4)
    await user.clear(input)
    await user.type(input, '9 m{Escape}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('4.00 m')
    expect(document.activeElement).not.toBe(input)
  })

  it('shows an error and restores the value when the change is rejected', async () => {
    const { input, user } = setup(4, false)
    await user.clear(input)
    await user.type(input, '1 m{Enter}')
    expect(input.className).toContain('invalid')
    expect(input.value).toBe('4.00 m')
  })

  it('shows an error for text that is not a length', async () => {
    const { onCommit, input, user } = setup(4)
    await user.clear(input)
    await user.type(input, 'abc{Enter}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.className).toContain('invalid')
  })
})
