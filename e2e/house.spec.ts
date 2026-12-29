import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

type Opening = { id: string; offset: number; sill: number; width: number; height: number }
type HookWindow = { __gardenTest: { store: { getState(): { house: { width: number; openings: Opening[] } } }; toScreen(x: number, y: number, z: number): { x: number; y: number } } }

const opening = (id: string) => page.evaluate((i) => (window as unknown as HookWindow).__gardenTest.store.getState().house.openings.find((o) => o.id === i)!, id)
/** A point on the default house's wall (10 m wide, along z = -4), in page pixels. */
const onWall = (along: number, up: number) => page.evaluate(([a, u]) => (window as unknown as HookWindow).__gardenTest.toScreen(a - 5, u, -4), [along, up])

async function drag(id: string, dx: number, dy: number): Promise<void> {
  const o = await opening(id)
  // Off centre, clear of the bars.
  const [x, y] = [o.offset + o.width * 0.3, o.sill + o.height * 0.4]
  const from = await onWall(x, y)
  const to = await onWall(x + dx, y + dy)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 3 })
  await page.mouse.up()
}

test.beforeAll(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  await page.waitForFunction(() => (window as unknown as Partial<HookWindow>).__gardenTest !== undefined)
})
test.afterAll(async () => closeApp(app))

test('doors and windows drag over the wall, upstairs too', async () => {
  await drag('win-1', 1, 2.5)
  await expect.poll(async () => (await opening('win-1')).sill).toBeCloseTo(3.4, 1)
  expect((await opening('win-1')).offset).toBeCloseTo(2.7, 1)
  // Dragging opens the House tab with that window marked.
  await expect(page.getByTestId('tab-house')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('opening-win-1')).toHaveClass(/selected/)

  // A door slides along but stays on the ground.
  // From 4.55 m: -1.55 lands in the middle of a 0.1 m step, so a pixel of mouse rounding can't tip it.
  await drag('door', -1.55, 1)
  await expect.poll(async () => (await opening('door')).offset).toBeCloseTo(3.0, 1)
  expect((await opening('door')).sill).toBe(0)

  // Onto the other window: refused, and it goes back.
  const before = await opening('door')
  await drag('door', 4.3, 0)
  await expect(page.getByTestId('notice')).toContainText('overlap')
  expect(await opening('door')).toEqual(before)

  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await opening('door')).offset).toBeCloseTo(4.55, 2)
})

test('a second door can be added and deleted', async () => {
  await page.getByTestId('tab-house').click()
  await page.getByTestId('add-door').click()
  await expect(page.getByTestId('opening-d1')).toBeVisible()
  await drag('d1', 0.5, 0)
  await expect.poll(async () => (await opening('d1')).offset).toBeCloseTo(0.5, 1)
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/house.png` })
  await page.keyboard.press('Delete')
  await expect(page.getByTestId('opening-d1')).toHaveCount(0)
})
