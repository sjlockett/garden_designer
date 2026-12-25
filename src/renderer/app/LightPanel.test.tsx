// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { lightPosition, readLight, useLightStore } from '../state/lightStore'
import { isTypingTarget } from './keys'
import { LightPanel } from './LightPanel'

beforeEach(() => {
  localStorage.clear()
  useLightStore.setState(readLight())
})
afterEach(cleanup)

it('the sliders move the light, and it is remembered', () => {
  render(<LightPanel />)
  fireEvent.change(screen.getByTestId('light-direction'), { target: { value: '270' } })
  fireEvent.change(screen.getByTestId('light-height'), { target: { value: '20' } })
  expect(useLightStore.getState()).toEqual({ direction: 270, height: 20 })
  expect(readLight()).toEqual({ direction: 270, height: 20 })
  expect(screen.getByText('270°')).toBeTruthy()
})

it('a remembered light that makes no sense is put right', () => {
  localStorage.setItem('light', '{"direction":"x","height":-40}')
  expect(readLight()).toEqual({ direction: 125, height: 10 })
  localStorage.setItem('light', '{')
  expect(readLight()).toEqual({ direction: 125, height: 55 })
})

it('direction is clockwise from the top of the top view; 90° high is overhead', () => {
  const at = (direction: number, height: number) => lightPosition({ direction, height }).map((v) => Math.sign(Math.round(v)) + 0)
  expect([at(0, 45), at(90, 45), at(180, 45), at(270, 45), at(30, 90)]).toEqual([[0, 1, -1], [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, 0]])
})

it('keyboard shortcuts still work after using a slider', () => {
  render(<LightPanel />)
  expect(isTypingTarget(screen.getByTestId('light-height'))).toBe(false)
})
