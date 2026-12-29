// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { PlantPicker } from './PlantPicker'

afterEach(cleanup)
beforeEach(() => usePlotStore.setState(initialPlotState()))

it('opens a group to show its plants, and places the one clicked', async () => {
  const user = userEvent.setup()
  render(<PlantPicker />)
  expect(screen.queryByTestId('place-tulip')).toBeNull()
  await user.click(screen.getByTestId('plants-bulbs'))
  expect(screen.getByTestId('place-tulip').title).toBe('Tulipa · 48 cm tall, 38 cm across')
  await user.click(screen.getByTestId('place-tulip'))
  expect(usePlotStore.getState().placeId).toBe('tulip')
  await user.click(screen.getByTestId('plants-bulbs'))
  expect(screen.queryByTestId('place-tulip')).toBeNull()
})

it('searches common and Latin names over every group', async () => {
  const user = userEvent.setup()
  render(<PlantPicker />)
  const names = () => screen.queryAllByRole('button').filter((b) => b.dataset['testid']?.startsWith('place-')).map((b) => b.textContent)
  await user.type(screen.getByTestId('plant-search'), 'fern')
  expect(names()).toEqual(['Tree fern', 'Male fern'])
  await user.clear(screen.getByTestId('plant-search'))
  await user.type(screen.getByTestId('plant-search'), 'ACER')
  expect(names()).toEqual(['Japanese maple'])
  await user.clear(screen.getByTestId('plant-search'))
  await user.type(screen.getByTestId('plant-search'), 'cactus')
  expect(names()).toEqual([])
  expect(screen.getByText('No plant matches “cactus”.')).toBeTruthy()
})
