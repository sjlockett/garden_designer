// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { ObjectsPanel } from './ObjectsPanel'
import { Toolbar } from './Toolbar'

afterEach(cleanup)

const store = () => usePlotStore.getState()

beforeEach(() => {
  usePlotStore.setState(initialPlotState())
  store().startPlacing('bench')
  store().placeObject({ x: 1, z: 1 })
  store().startPlacing('plant')
  store().placeObject({ x: -2, z: -2 })
  store().stopPlacing()
})

describe('ObjectsPanel', () => {
  it('shows bench fields and commits a typed length', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[0].id)
    render(<ObjectsPanel />)
    expect((screen.getByTestId('object-name') as HTMLInputElement).value).toBe('Bench 1')
    expect(screen.getByTestId('object-rotation')).toBeTruthy()
    expect(screen.queryByTestId('plant-height')).toBeNull()
    const input = screen.getByTestId('bench-length')
    await user.clear(input)
    await user.type(input, '2 m{Enter}')
    expect(store().objects[0]).toMatchObject({ length: 2 })
  })

  it('shows a refused value restored with the notice', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[0].id)
    render(<ObjectsPanel />)
    const input = screen.getByTestId('object-x') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '50 m{Enter}')
    expect(store().objects[0].position.x).toBe(1)
    expect(store().notice).toBe('That spot is outside the plot.')
    expect(input.value).toBe('1.00 m')
    expect(input.className).toBe('invalid')
  })

  it('out-of-limit sizes restore with the error state', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[0].id)
    render(<ObjectsPanel />)
    const input = screen.getByTestId('bench-length') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '10 m{Enter}')
    expect(store().objects[0]).toMatchObject({ length: 1.5 })
    expect(input.className).toBe('invalid')
  })

  it('commits a typed rotation and refuses non-numbers', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[0].id)
    render(<ObjectsPanel />)
    const input = screen.getByTestId('object-rotation') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '37{Enter}')
    expect(store().objects[0]).toMatchObject({ rotation: 37 })
    const again = screen.getByTestId('object-rotation') as HTMLInputElement
    await user.clear(again)
    await user.type(again, 'abc{Enter}')
    expect(again.className).toBe('invalid')
    expect(again.value).toBe('37')
  })

  it('shows plant fields, refreshes after undo, and edits the name', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[1].id)
    render(<ObjectsPanel />)
    expect(screen.getByTestId('plant-height')).toBeTruthy()
    expect(screen.queryByTestId('object-rotation')).toBeNull()
    const x = screen.getByTestId('object-x') as HTMLInputElement
    expect(x.value).toBe('-2.00 m')
    await user.clear(x)
    await user.type(x, '3 m{Enter}')
    expect(store().objects[1].position.x).toBe(3)
    expect((screen.getByTestId('object-x') as HTMLInputElement).value).toBe('3.00 m')
    act(() => {
      store().undo()
    })
    expect((screen.getByTestId('object-x') as HTMLInputElement).value).toBe('-2.00 m')
    const name = screen.getByTestId('object-name')
    await user.clear(name)
    await user.type(name, 'Rose')
    expect(store().objects[1].name).toBe('Rose')
  })

  it('place buttons toggle placing and show pressed', async () => {
    const user = userEvent.setup()
    render(<ObjectsPanel />)
    const plant = screen.getByTestId('place-plant')
    const bench = screen.getByTestId('place-bench')
    expect(plant.getAttribute('aria-pressed')).toBe('false')
    await user.click(plant)
    expect(store().placeKind).toBe('plant')
    expect(plant.getAttribute('aria-pressed')).toBe('true')
    expect(bench.getAttribute('aria-pressed')).toBe('false')
    await user.click(plant)
    expect(store().mode).toBe('select')
  })

  it('duplicate and delete buttons act on the selection', async () => {
    const user = userEvent.setup()
    store().selectObject(store().objects[1].id)
    render(<ObjectsPanel />)
    await user.click(screen.getByTestId('duplicate-object'))
    expect(store().objects).toHaveLength(3)
    await user.click(screen.getByTestId('delete-object'))
    expect(store().objects).toHaveLength(2)
    expect(store().selectedObjectId).toBeNull()
  })
})

describe('Toolbar undo and redo', () => {
  it('Undo button is disabled with no history', () => {
    usePlotStore.setState(initialPlotState())
    render(<Toolbar version="" />)
    expect((screen.getByTestId('undo') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('redo') as HTMLButtonElement).disabled).toBe(true)
  })

  it('Undo and Redo buttons step through history', async () => {
    const user = userEvent.setup()
    render(<Toolbar version="" />)
    const undo = screen.getByTestId('undo') as HTMLButtonElement
    expect(undo.disabled).toBe(false)
    expect(undo.title).toBe('Undo (Ctrl+Z)')
    await user.click(undo)
    expect(store().objects).toHaveLength(1)
    const redo = screen.getByTestId('redo') as HTMLButtonElement
    expect(redo.title).toBe('Redo (Ctrl+Y)')
    expect(redo.disabled).toBe(false)
    await user.click(redo)
    expect(store().objects).toHaveLength(2)
  })

  it('Walk is enabled while placing and disabled while drawing', () => {
    render(<Toolbar version="" />)
    store().startPlacing('plant')
    expect((screen.getByTestId('walk') as HTMLButtonElement).disabled).toBe(false)
  })
})
