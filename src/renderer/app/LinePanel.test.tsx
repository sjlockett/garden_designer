// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { LineType } from '../lines/types'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { ObjectsPanel } from './ObjectsPanel'
import { handleShortcut } from './shortcuts'
import { SidePanel } from './SidePanel'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

const store = () => usePlotStore.getState()
const draw = (type: LineType) => {
  store().startLine(type)
  for (const p of [{ x: 0, z: 0 }, { x: 2, z: 0 }]) store().drawClick(p)
  store().finishDrawing()
}
const key = (k: string, ctrlKey = false) => act(() => void handleShortcut(new KeyboardEvent('keydown', { key: k, ctrlKey }), store()))

describe('line panel', () => {
  it('buttons start and cancel drawing, with help for lines', async () => {
    const user = userEvent.setup()
    render(<ObjectsPanel />)
    expect(screen.getByRole('heading', { name: 'Boundaries' })).toBeTruthy()
    await user.click(screen.getByTestId('draw-wall'))
    expect(store()).toMatchObject({ mode: 'draw-line', drawLineType: 'wall' })
    expect(screen.getByText('Drawing a garden wall')).toBeTruthy()
    act(() => store().drawClick({ x: 0, z: 0 }))
    expect(screen.getByTestId('draft-count').textContent).toBe('1 point placed')
    act(() => void store().finishDrawing())
    expect(screen.getByTestId('draw-error').textContent).toBe('Place at least 2 points before finishing.')
    await user.click(screen.getByTestId('draw-wall'))
    expect(store().mode).toBe('select')
  })

  it('shows the fields each type has, and applies them', async () => {
    const user = userEvent.setup()
    render(<ObjectsPanel />)
    act(() => draw('fence'))
    await user.selectOptions(screen.getByTestId('fence-style'), 'picket')
    expect(store().lines[0]).toMatchObject({ style: 'picket', height: 0.9 })
    expect(screen.queryByTestId('wall-thickness')).toBeNull()
    act(() => draw('hedge'))
    const type = async (id: string, text: string) => {
      await user.clear(screen.getByTestId(id))
      await user.type(screen.getByTestId(id), `${text}{Enter}`)
    }
    await type('hedge-width', '1 m')
    await type('line-height', '3 m')
    await type('line-edge-input-0', '3 m')
    expect(store().lines[1]).toMatchObject({ width: 1, height: 3, points: [{ x: 0, z: 0 }, { x: 3, z: 0 }] })
    act(() => draw('wall'))
    await type('wall-thickness', '30 cm')
    expect(store().lines[2]).toMatchObject({ thickness: 0.3 })
    expect(screen.queryByTestId('hedge-width')).toBeNull()
  })

  it('selecting a line shows the Objects tab; Ctrl+D, Delete and Escape act on it', () => {
    render(<SidePanel />)
    act(() => draw('fence'))
    expect(screen.getByTestId('line-editor')).toBeTruthy()
    key('d', true)
    expect(store().lines).toHaveLength(2)
    key('Delete')
    expect(store().lines).toHaveLength(1)
    act(() => store().selectLine(store().lines[0].id))
    key('Escape')
    expect(store().selectedLineId).toBeNull()
  })
})
