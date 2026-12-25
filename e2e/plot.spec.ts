import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
})

test.afterAll(async () => {
  await closeApp(app)
})

test('rectangle form sets the plot size', async () => {
  await page.getByTestId('rect-width').fill('12 m')
  await page.getByTestId('rect-length').fill('600 cm')
  await page.getByTestId('rect-apply').click()
  await expect(page.getByTestId('plot-area')).toHaveText('72.00 m²')
})

test('editing an edge length updates the area', async () => {
  const edge = page.getByTestId('edge-input-0')
  await edge.fill('1400 cm')
  await edge.press('Enter')
  await expect(page.getByTestId('plot-area')).toHaveText('84.00 m²')
  await expect(page.getByTestId('edge-input-0')).toHaveValue('14.00 m')
})

test('an invalid edge length is rejected', async () => {
  const edge = page.getByTestId('edge-input-1')
  await edge.fill('0 m')
  await edge.press('Enter')
  await expect(page.getByTestId('edge-input-1')).toHaveClass(/invalid/)
  await expect(page.getByTestId('edge-input-1')).toHaveValue('6.00 m')
  await expect(page.getByTestId('plot-area')).toHaveText('84.00 m²')
})

test('T in a text field does not toggle the view', async () => {
  await page.getByTestId('rect-width').press('t')
  await expect(page.getByTestId('top-view')).not.toHaveClass(/active/)
})

test('draw an irregular plot in top view by clicking', async () => {
  await page.getByTestId('top-view').click()
  await expect(page.getByTestId('top-view')).toHaveClass(/active/)
  await page.getByTestId('draw-plot').click()
  await expect(page.getByTestId('draft-count')).toHaveText('0 corners placed')

  const box = (await page.locator('[data-testid="viewport"] canvas').boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  // An irregular quadrilateral around the centre (screen px offsets).
  const corners: [number, number][] = [
    [-200, -150],
    [220, -120],
    [160, 170],
    [-180, 120]
  ]
  // Let the top view camera settle before clicking.
  await page.waitForTimeout(300)
  for (const [dx, dy] of corners) {
    await page.mouse.click(cx + dx, cy + dy)
  }
  await expect(page.getByTestId('draft-count')).toHaveText('4 corners placed')
  await page.screenshot({ path: 'test-results/m1-drawing.png' })

  // Click the first corner again to close the outline.
  await page.mouse.click(cx + corners[0][0], cy + corners[0][1])

  await expect(page.getByTestId('edge-list').locator('input')).toHaveCount(4)
  const area = await page.getByTestId('plot-area').textContent()
  expect(parseFloat(area!)).toBeGreaterThan(10)
  await expect(page.getByTestId('draw-plot')).toHaveText('Draw plot')
  await page.screenshot({ path: 'test-results/m1-top.png' })
})

test('a crossing outline explains why it cannot be finished', async () => {
  await page.getByTestId('draw-plot').click()
  const box = (await page.locator('[data-testid="viewport"] canvas').boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  // Bow-tie: the 2nd and 4th edges cross.
  const corners: [number, number][] = [
    [-150, -120],
    [150, 120],
    [150, -120],
    [-150, 120]
  ]
  for (const [dx, dy] of corners) await page.mouse.click(cx + dx, cy + dy)
  await page.mouse.click(cx + corners[0][0], cy + corners[0][1])

  await expect(page.getByTestId('draw-error')).toContainText('crosses itself')
  await expect(page.getByTestId('draft-count')).toHaveText('4 corners placed')

  await page.keyboard.press('Backspace')
  await expect(page.getByTestId('draw-error')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('draw-plot')).toHaveText('Draw plot')
})

test('back to the 3D view', async () => {
  await page.keyboard.press('t')
  await expect(page.getByTestId('top-view')).not.toHaveClass(/active/)
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'test-results/m1-plot.png' })
})
