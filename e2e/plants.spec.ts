import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

type Placed = { id: string; species?: string; rotation?: number; position: { x: number; z: number } }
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

test('a pleached tree turns with the ring, and its panel catches clicks', async () => {
  await page.getByRole('tab', { name: 'Objects' }).click()
  await page.getByTestId('plant-search').fill('pleached')
  await page.getByTestId('place-photinia-pleached').click()
  const ground = await at(-3, -0.15, 2)
  await page.mouse.move(ground.x, ground.y)
  await page.mouse.click(ground.x, ground.y)
  await page.keyboard.press('Escape')
  const find = async () => (await objects()).find((o) => o.species === 'photinia-pleached')!
  await expect.poll(async () => (await find())?.rotation).toBe(0)
  const { id, position: p } = await find()
  const leaf = await at(p.x + 0.45, 2.2, p.z)
  await page.mouse.click(leaf.x, leaf.y)
  await expect.poll(selected).toBe(id)
  // The ring stands 0.3 m clear of the panel's ends: drag it from the right-hand end to the front.
  const y = -0.12
  const from = await at(p.x + 1.05, y, p.z)
  const mid = await at(p.x + 0.74, y, p.z + 0.74)
  const to = await at(p.x, y, p.z + 1.05)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(mid.x, mid.y, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await find()).rotation).toBe(270)
  await page.getByTestId('object-rotation').fill('90')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await find()).rotation).toBe(90)
})
