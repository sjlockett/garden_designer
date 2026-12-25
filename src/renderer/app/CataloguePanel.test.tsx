// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { CataloguePanel } from './CataloguePanel'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('CataloguePanel', () => {
  it('shows four groups with 4, 5, 4 and 3 buttons', () => {
    render(<CataloguePanel />)
    const groups = screen.getAllByRole('group')
    expect(groups.map((g) => g.querySelectorAll('button').length)).toEqual([4, 5, 4, 3])
    expect(screen.getByRole('heading', { name: 'Simple plants' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Furniture' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Structures' })).toBeTruthy()
  })

  it('clicking Shed starts placing shed and presses it', async () => {
    const user = userEvent.setup()
    render(<CataloguePanel />)
    const shed = screen.getByTestId('place-shed')
    await user.click(shed)
    expect(usePlotStore.getState().placeId).toBe('shed')
    expect(shed.getAttribute('aria-pressed')).toBe('true')
    expect(shed.className).toContain('active')
  })

  it('clicking the pressed button stops placing', async () => {
    const user = userEvent.setup()
    render(<CataloguePanel />)
    await user.click(screen.getByTestId('place-shed'))
    await user.click(screen.getByTestId('place-shed'))
    expect(usePlotStore.getState().mode).toBe('select')
  })

  it('button title shows the default size', () => {
    render(<CataloguePanel />)
    expect(screen.getByTestId('place-shed').title).toBe('2.40 × 1.80 m')
    expect(screen.getByTestId('place-shrub').title).toBe('1.20 m tall, 1.00 m across')
  })
})
