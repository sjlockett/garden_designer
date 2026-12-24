// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { box } from '../walk/fixtures'
import { SidePanel } from './SidePanel'
import { Toolbar } from './Toolbar'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

const store = () => usePlotStore.getState()
const draw = (start: () => void) =>
  act(() => {
    start()
    for (const p of box(0, 0, 3, 2)) store().drawClick(p)
    store().finishDrawing()
  })
const text = (id: string) => screen.getByTestId(id).textContent

it('shows areas, a line’s total length and a pond’s water', () => {
  render(<SidePanel />)
  draw(() => store().startArea('path'))
  expect(text('area-size')).toBe('6.00 m²')
  act(() => store().deleteArea(store().areas[0].id))
  draw(() => store().startLine('fence'))
  expect(text('line-length')).toBe('8.00 m')
  act(() => store().deleteLine(store().lines[0].id))
  draw(() => store().startPond())
  expect(text('pond-size')).toBe('6.00 m²')
  expect(text('pond-volume')).toMatch(/^about \d,\d\d0 litres$/)
  act(() => store().deletePond(store().ponds[0].id))
  draw(() => store().startTerrace())
  expect(text('terrace-size')).toBe('6.00 m²')
})

it('the Measure button and M switch the tape measure on and off', () => {
  render(<Toolbar version="" />)
  fireEvent.click(screen.getByTestId('measure'))
  expect(screen.getByTestId('measure').getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(window, { key: 'm', code: 'KeyM' })
  expect(store().mode).toBe('select')
  fireEvent.keyDown(window, { key: 'm', code: 'KeyM' })
  expect(store().mode).toBe('measure')
  act(() => store().startPond())
  expect(screen.getByTestId('measure')).toHaveProperty('disabled', true)
})
