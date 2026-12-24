// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AreaType } from '../areas/types'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { box } from '../walk/fixtures'
import { ObjectsPanel } from './ObjectsPanel'
import { handleShortcut } from './shortcuts'
import { SidePanel } from './SidePanel'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

const store = () => usePlotStore.getState()
const draw = (type: AreaType) => {
  store().startArea(type)
  for (const p of box(0, 0, 2, 1)) store().drawClick(p)
  store().finishDrawing()
}

describe('area buttons', () => {
  it('start drawing, cancel when pressed again, and cannot be dragged', async () => {
    const user = userEvent.setup()
    render(<ObjectsPanel />)
    expect(screen.getByRole('heading', { name: 'Beds' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Landscaping' })).toBeTruthy()
    for (const t of ['raised-bed', 'border', 'path', 'gravel', 'decking']) {
      const b = screen.getByTestId(`draw-${t}`)
      expect(b.title).toBe('Click, then draw the outline')
      expect(b.draggable).toBeFalsy()
    }
    await user.click(screen.getByTestId('draw-path'))
    expect(store()).toMatchObject({ mode: 'draw-area', drawAreaType: 'path' })
    expect(screen.getByTestId('draw-path').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Drawing a path')).toBeTruthy()
    await user.click(screen.getByTestId('draw-gravel'))
    expect(store().drawAreaType).toBe('gravel')
    await user.click(screen.getByTestId('draw-gravel'))
    expect(store().mode).toBe('select')
  })
})

describe('area fields', () => {
  it('a raised bed has a name, height, material and edges', async () => {
    const user = userEvent.setup()
    draw('raised-bed')
    render(<ObjectsPanel />)
    await user.clear(screen.getByTestId('area-name'))
    await user.type(screen.getByTestId('area-name'), 'Herbs')
    await user.selectOptions(screen.getByTestId('bed-material'), 'brick')
    const height = screen.getByTestId('bed-height')
    await user.clear(height)
    await user.type(height, '60 cm{Enter}')
    expect(store().areas[0]).toMatchObject({ name: 'Herbs', material: 'brick', height: 0.6 })
    const edge = screen.getByTestId('area-edge-input-0')
    await user.clear(edge)
    await user.type(edge, '3{Enter}')
    expect(store().areas[0].outline[1].x).toBeCloseTo(3, 9)
  })

  it('refuses a height outside the limits', async () => {
    const user = userEvent.setup()
    draw('raised-bed')
    render(<ObjectsPanel />)
    const height = screen.getByTestId('bed-height') as HTMLInputElement
    const shown = height.value
    await user.clear(height)
    await user.type(height, '2{Enter}')
    expect(height.className).toContain('invalid')
    expect(height.value).toBe(shown)
  })

  it('a path has edges but no height or material; its buttons copy and delete it', async () => {
    const user = userEvent.setup()
    draw('path')
    render(<ObjectsPanel />)
    expect(screen.queryByTestId('bed-height')).toBeNull()
    expect(screen.queryByTestId('bed-material')).toBeNull()
    expect(screen.getByTestId('area-edge-input-3')).toBeTruthy()
    await user.click(screen.getByTestId('duplicate-area'))
    expect(store().areas).toHaveLength(2)
    await user.click(screen.getByTestId('delete-area'))
    expect(store().areas).toHaveLength(1)
  })
})

it('drawing or selecting an area shows the Objects tab', () => {
  draw('path')
  const { id } = store().areas[0]
  act(() => store().selectArea(null))
  render(<SidePanel />)
  const tab = () => screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.testid
  expect(tab()).toBe('tab-plot')
  act(() => store().selectArea(id))
  expect(tab()).toBe('tab-objects')
  act(() => screen.getByTestId('tab-house').click())
  act(() => store().startArea('border'))
  expect(tab()).toBe('tab-objects')
})

it('Ctrl+D, Delete and Escape act on the selected area, but not while drawing', () => {
  const key = (k: string, init: KeyboardEventInit = {}) => new KeyboardEvent('keydown', { key: k, ...init })
  draw('path')
  expect(handleShortcut(key('d', { ctrlKey: true }), store())).toBe(true)
  expect(store().areas).toHaveLength(2)
  expect(handleShortcut(key('Delete'), store())).toBe(true)
  expect(store().areas).toHaveLength(1)
  store().selectArea(store().areas[0].id)
  expect(handleShortcut(key('Escape'), store())).toBe(true)
  expect(store().selectedAreaId).toBeNull()
  store().startArea('path')
  expect(handleShortcut(key('Escape'), store())).toBe(false)
  expect(handleShortcut(key('Backspace'), store())).toBe(false)
})
