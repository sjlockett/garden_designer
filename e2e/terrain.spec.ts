import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

async function launch() {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
}

test.beforeAll(launch)

test.afterAll(async () => {
  await closeApp(app)
})

const VIEW_FACTOR = 1.3 // keep in step with src/renderer/scene/fit.ts

/** Screen position of a plot point (metres) in top view of the default 10 x 8 m plot centred on the origin. */
async function screenOf(x: number, z: number): Promise<[number, number]> {
  const box = (await page.locator('[data-testid="viewport"] canvas').boundingBox())!
  const zoom = Math.min(box.width / (10 * VIEW_FACTOR), box.height / (8 * VIEW_FACTOR))
  return [box.x + box.width / 2 + x * zoom, box.y + box.height / 2 + z * zoom]
}

async function clickPlot(x: number, z: number) {
  const [sx, sy] = await screenOf(x, z)
  await page.mouse.click(sx, sy)
}

async function dragPlot(from: [number, number], to: [number, number]) {
  const [fx, fy] = await screenOf(...from)
  const [tx, ty] = await screenOf(...to)
  await page.mouse.move(fx, fy)
  await page.mouse.down()
  await page.mouse.move((fx + tx) / 2, (fy + ty) / 2, { steps: 5 })
  await page.mouse.move(tx, ty, { steps: 5 })
  await page.mouse.up()
}

const edgeValues = () =>
  page.locator('[data-testid^="terrace-edge-input-"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))

test('the ground fall can be set', async () => {
  await page.getByTestId('tab-ground').click()
  const fall = page.getByTestId('ground-fall')
  await fall.fill('60 cm')
  await fall.press('Enter')
  await expect(fall).toHaveValue('60 cm')
})

test('draw a patio along the house edge', async () => {
  await page.getByTestId('top-view').click()
  await expect(page.getByTestId('top-view')).toHaveClass(/active/)
  await page.getByTestId('start-terrace').click()
  await expect(page.getByTestId('draft-count')).toHaveText('0 corners placed')
  await page.waitForTimeout(300)

  const corners: [number, number][] = [
    [-5, -4],
    [5, -4],
    [5, -1.5],
    [-5, -1.5]
  ]
  for (const [x, z] of corners) await clickPlot(x, z)
  await expect(page.getByTestId('draft-count')).toHaveText('4 corners placed')
  await clickPlot(...corners[0])

  await page.getByTestId('tab-ground').click()
  await expect(page.getByTestId('terrace-list')).toContainText('Patio')
  await expect(page.getByTestId('terrace-list')).toContainText('-15 cm')
  await expect(page.getByTestId('wall-summary')).toHaveText('Retaining wall on 3 edges')
  await page.getByTestId('terrace-list').getByRole('button').first().click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/m2-patio-top.png' })
})

test('a corner dragged outside the plot is refused; a valid drag reshapes the patio', async () => {
  await expect(page.getByTestId('terrace-editor')).toBeVisible()
  const before = await edgeValues()
  expect(before).toHaveLength(4)

  // Outside the plot: refused, edge lengths unchanged.
  await dragPlot([5, -1.5], [5.5, -1.5])
  await expect(page.getByTestId('notice')).toContainText('inside the plot')
  expect(await edgeValues()).toEqual(before)

  // A valid nearby point: an edge changes.
  await dragPlot([5, -1.5], [5, -2.5])
  await expect.poll(edgeValues).not.toEqual(before)

  // Put it back for the following tests.
  await dragPlot([5, -2.5], [5, -1.5])
  await expect.poll(edgeValues).toEqual(before)
  await expect(page.getByTestId('wall-summary')).toHaveText('Retaining wall on 3 edges')
})

test('add steps on the far edge', async () => {
  await page.getByTestId('add-steps-2').click()
  await expect(page.locator('[data-testid^="flight-info-"]').first()).toHaveText(/^(1 step, [\d.]+ cm|\d+ steps, [\d.]+ cm each)$/)

  await page.getByTestId('top-view').click()
  await expect(page.getByTestId('top-view')).not.toHaveClass(/active/)
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'test-results/m2-patio-3d.png' })

  // Zoom in towards the scene centre, just in front of the flight, so its riser is clearly visible.
  const box = (await page.locator('[data-testid="viewport"] canvas').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -100)
  await page.waitForTimeout(1000)
  await page.screenshot({ path: 'test-results/m2-steps-close.png' })
})

test('a plot edit that would cut the patio is refused', async () => {
  await page.getByTestId('tab-plot').click()
  const edge = page.getByTestId('edge-input-1')
  await edge.fill('2 m')
  await edge.press('Enter')
  await expect(page.getByTestId('notice')).toContainText('Patio')
  await expect(page.getByTestId('plot-area')).toHaveText('80.00 m²')
})

test('a new boundary that strands the patio needs confirmation', async () => {
  await page.getByTestId('rect-width').fill('4 m')
  await page.getByTestId('rect-length').fill('4 m')
  await page.getByTestId('rect-apply').click()
  await expect(page.getByTestId('boundary-dialog')).toContainText('Patio')

  await page.getByTestId('cancel-boundary').click()
  await expect(page.getByTestId('boundary-dialog')).toHaveCount(0)
  await expect(page.getByTestId('plot-area')).toHaveText('80.00 m²')

  await page.getByTestId('rect-apply').click()
  await page.getByTestId('confirm-boundary').click()
  await expect(page.getByTestId('plot-area')).toHaveText('16.00 m²')
  await page.getByTestId('tab-ground').click()
  await expect(page.getByTestId('terrace-list').locator('li')).toHaveCount(0)
})

test('the default house can be resized and its door moved', async () => {
  // A fresh app, so the house is the default one: 10 m wide, door centred, a window either side.
  await closeApp(app)
  await launch()

  await page.getByTestId('tab-house').click()
  const width = page.getByTestId('house-width')
  await expect(width).toHaveValue('10.00 m')
  await expect(page.getByTestId('opening-door-offset')).toHaveValue('4.55 m')
  await width.fill('6 m')
  await width.press('Enter')
  await expect(width).toHaveValue('6.00 m')
  await expect(page.getByTestId('notice')).toHaveCount(0)
  // Packed from the right end: the second window at 4.8 m, the door next to it at 3.9 m.
  await expect(page.getByTestId('opening-win-2-offset')).toHaveValue('4.80 m')
  await expect(page.getByTestId('opening-door-offset')).toHaveValue('3.90 m')

  const offset = page.getByTestId('opening-door-offset')
  await offset.fill('3 m')
  await offset.press('Enter')
  await expect(offset).toHaveValue('3.00 m')
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'test-results/m2-house.png' })
})
