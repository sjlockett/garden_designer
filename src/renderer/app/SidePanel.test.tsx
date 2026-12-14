// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { SidePanel } from './SidePanel'

afterEach(cleanup)

const store = () => usePlotStore.getState()
const selectedTab = () => screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.testid

beforeEach(() => {
  usePlotStore.setState({
    ...initialPlotState(),
    terraces: [
      {
        id: 't1',
        name: 'Patio',
        outline: [{ x: -4, z: -3 }, { x: -1, z: -3 }, { x: -1, z: -1 }, { x: -4, z: -1 }],
        height: 0,
        surface: 'paving',
        flights: []
      }
    ]
  })
  store().startPlacing('plant')
  store().placeObject({ x: 2, z: 2 })
  store().stopPlacing()
})

describe('SidePanel', () => {
  it('selecting an object shows the Objects tab', () => {
    render(<SidePanel />)
    expect(selectedTab()).toBe('tab-plot')
    act(() => store().selectObject(store().objects[0].id))
    expect(selectedTab()).toBe('tab-objects')
  })

  it('selecting a terrace in the scene shows the Ground tab', () => {
    render(<SidePanel />)
    act(() => store().selectObject(store().objects[0].id))
    expect(selectedTab()).toBe('tab-objects')
    act(() => store().selectTerrace('t1'))
    expect(selectedTab()).toBe('tab-ground')
  })
})
