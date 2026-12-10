// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { rectangle } from '../plot/geometry'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { GroundPanel } from './GroundPanel'

afterEach(cleanup)

beforeEach(() => {
  const outline = [
    { x: -5, z: -4 },
    { x: 5, z: -4 },
    { x: 5, z: -1 },
    { x: -5, z: -1 }
  ]
  const farEdge = outline.findIndex((p, i) => p.z === -1 && outline[(i + 1) % outline.length].z === -1)
  usePlotStore.setState({
    ...initialPlotState(),
    boundary: rectangle(10, 8),
    existing: { atHouse: -0.15, fall: 0.6 },
    terraces: [
      {
        id: 'p1',
        name: 'Patio',
        outline,
        height: -0.15,
        surface: 'paving',
        flights: [{ id: 'f1', edgeIndex: farEdge, offset: 4.4, width: 1.2 }]
      }
    ],
    selectedTerraceId: 'p1'
  })
})

describe('GroundPanel', () => {
  it('shows the step count and rise of a flight', () => {
    render(<GroundPanel />)
    expect(screen.getByTestId('flight-info-f1').textContent).toBe('2 steps, 11.3 cm each')
  })

  it('says "step" for a one-step flight', () => {
    usePlotStore.setState({ existing: { atHouse: -0.15, fall: 0.3 } })
    render(<GroundPanel />)
    expect(screen.getByTestId('flight-info-f1').textContent).toBe('1 step, 11.2 cm')
  })

  it('updates the terrace list when a negative height is typed', async () => {
    const user = userEvent.setup()
    render(<GroundPanel />)
    const input = screen.getByTestId('terrace-height')
    await user.clear(input)
    await user.type(input, '-45 cm{Enter}')
    expect(screen.getByTestId('terrace-list').textContent).toContain('-45 cm')
  })

  it('typing a name is one undo step per visit to the field', async () => {
    const user = userEvent.setup()
    render(<GroundPanel />)
    const input = screen.getByTestId('terrace-name')
    await user.clear(input)
    await user.type(input, 'Deck')
    await user.tab()
    await user.type(input, ' 2')
    expect(usePlotStore.getState().terraces[0].name).toBe('Deck 2')
    expect(usePlotStore.getState().undo()).toBe(true)
    expect(usePlotStore.getState().terraces[0].name).toBe('Deck')
    expect(usePlotStore.getState().undo()).toBe(true)
    expect(usePlotStore.getState().terraces[0].name).toBe('Patio')
    expect(usePlotStore.getState().canUndo()).toBe(false)
  })
})
