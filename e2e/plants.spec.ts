import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

type Placed = { id: string; species?: string; position: { x: number; z: number } }
type Hook = { store: { getState(): { objects: Placed[]; selectedObjectId: string | null } }; toScreen(x: number, y: number, z: number): { x: number; y: number } }
type HookWindow = { __gardenTest: Hook }

const objects = () => page.evaluate(() => (window as unknown as HookWindow).__gardenTest.store.getState().objects)
const selected = () => page.evaluate(() => (window as unknown as HookWindow).__gardenTest.store.getState().selectedObjectId)
const at = (x: number, y: number, z: number) => page.evaluate(([a, b, c]) => (window as unknown as HookWindow).__gardenTest.toScreen(a, b, c), [x, y, z])

test.beforeAll(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  await page.waitForFunction(() => (window as unknown as Partial<HookWindow>).__gardenTest !== undefined)
})
test.afterAll(async () => closeApp(app))

test('a real plant can be placed, picked by its crown or its foot, dragged and undone', async () => {
  await page.getByRole('tab', { name: 'Objects' }).click()
  await page.getByTestId('plant-search').fill('dicksonia')
  await page.getByTestId('place-tree-fern').click()
  const ground = await at(0, -0.15, 0)
  await page.mouse.move(ground.x, ground.y)
  await page.mouse.click(ground.x, ground.y)
  await expect.poll(async () => (await objects()).map((o) => o.species)).toEqual(['tree-fern'])
  await page.keyboard.press('Escape')
  const [fern] = await objects()

  const away = await at(3, -0.15, 3)
  for (const up of [1.6, 0.4]) {
    await page.mouse.click(away.x, away.y)
    await expect.poll(selected).toBeNull()
    const spot = await at(fern.position.x, up, fern.position.z)
    await page.mouse.click(spot.x, spot.y)
    await expect.poll(selected).toBe(fern.id)
  }
  await expect(page.getByTestId('plant-latin')).toContainText('Dicksonia antarctica')

  const from = await at(fern.position.x, 0.2, fern.position.z)
  const to = await at(fern.position.x + 2, 0.2, fern.position.z)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await objects())[0].position.x).toBeCloseTo(fern.position.x + 2, 0)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await objects())[0].position).toEqual(fern.position)
})
