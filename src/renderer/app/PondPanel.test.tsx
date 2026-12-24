// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { box } from '../walk/fixtures'
import { handleShortcut } from './shortcuts'
import { SidePanel } from './SidePanel'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

const store = () => usePlotStore.getState()
const draw = () => {
  store().startPond()
  for (const p of box(0, 0, 2, 2)) store().drawClick(p)
  store().finishDrawing()
}
const key = (k: string, ctrlKey = false) => act(() => void handleShortcut(new KeyboardEvent('keydown', { key: k, ctrlKey }), store()))

describe('pond panel', () => {
  it('the Water group has a pond to draw and two plants to place', async () => {
    const user = userEvent.setup()
    render(<SidePanel />)
    act(() => store().startPond())
    expect(screen.getByRole('group', { name: 'Water' }).textContent).toBe('PondReedsWater lily')
    expect(screen.getByText('Drawing a pond')).toBeTruthy()
    expect(screen.getByTestId('draw-pond').getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByTestId('draw-pond'))
    expect(store().mode).toBe('select')
  })

  it('edits the selected pond, and shortcuts act on it', async () => {
    const user = userEvent.setup()
    render(<SidePanel />)
    act(draw)
    await user.clear(screen.getByTestId('pond-depth'))
    await user.type(screen.getByTestId('pond-depth'), '80 cm{Enter}')
    await user.selectOptions(screen.getByTestId('pond-edging'), 'liner')
    expect(store().ponds[0]).toMatchObject({ depth: 0.8, edging: 'liner' })
    expect(screen.getAllByTestId(/pond-edge-input/)).toHaveLength(4)
    key('d', true)
    expect(store().ponds).toHaveLength(2)
    key('Delete')
    expect(store().ponds).toHaveLength(1)
    act(() => store().selectPond(store().ponds[0].id))
    key('Escape')
    expect(store().selectedPondId).toBeNull()
  })

  it('a pond plant can only change to another pond plant', () => {
    render(<SidePanel />)
    act(() => {
      draw()
      store().dropObject('lily', { x: 1, z: 1 })
    })
    expect([...screen.getByTestId('plant-form').querySelectorAll('option')].map((o) => o.value)).toEqual(['reeds', 'lily'])
  })
})
