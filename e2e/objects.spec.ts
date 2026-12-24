import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

const GROUND = -0.15
const SEAT = GROUND + 0.45

test.beforeAll(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  // Wait for the scene's first frame: a key pressed while the app is still starting is lost.
  await page.waitForFunction(() => (window as unknown as { __gardenCamera?: unknown }).__gardenCamera !== undefined)
  await page.waitForFunction(() => (window as unknown as { __gardenTest?: unknown }).__gardenTest !== undefined)
  // While the mouse is captured, real mouse movement would turn the walker; drop it (see walk.spec.ts).
  await page.evaluate(() => {
    document.addEventListener(
      'mousemove',
      (e) => {
        if (document.pointerLockElement !== null) e.stopImmediatePropagation()
      },
      true
    )
  })
})

test.afterAll(async () => {
  await closeApp(app)
})

type Obj = {
  id: string
  kind: 'plant' | 'item'
  type?: string
  position: { x: number; z: number }
  rotation: number
  width: number
  depth: number
}
type Snap = { mode: string; objects: Obj[]; notice: string | null; selected: string | null; dragging: boolean }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, objects: s.objects, notice: s.notice, selected: s.selectedObjectId, dragging: s.dragging }
  })
const count = async () => (await state()).objects.length
const bench = async () => (await state()).objects.find((o) => o.kind === 'item' && o.type === 'bench')!

const toScreen = (x: number, y: number, z: number) =>
  page.evaluate(
    ([a, b, c]) => (window as unknown as { __gardenTest: { toScreen(x: number, y: number, z: number): { x: number; y: number } } }).__gardenTest.toScreen(a, b, c),
    [x, y, z] as const
  )

async function clickAt(x: number, z: number, y = GROUND) {
  const p = await toScreen(x, y, z)
  await page.mouse.click(p.x, p.y)
}

/** Press at `from`, move in steps to `to`, release. All points are page coordinates. */
async function drag(from: { x: number; y: number }, to: { x: number; y: number }, steps = 10) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
  await page.mouse.up()
  await page.waitForFunction(() => !(window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState().dragging)
}

test('place a plant and a bench by clicking the plot', async () => {
  await page.getByTestId('tab-objects').click()
  await page.getByTestId('place-shrub').click()
  await clickAt(2, 1)
  await expect.poll(count).toBe(1)
  await page.getByTestId('place-bench').click()
  await clickAt(-2, 2)
  await expect.poll(count).toBe(2)
  const s = await state()
  expect(s.objects.map((o) => o.kind).sort()).toEqual(['item', 'plant'])
  expect(s.objects.find((o) => o.kind === 'item')!.type).toBe('bench')
})

test('a click outside the plot while placing adds nothing and shows the notice', async () => {
  // Still placing a bench.
  expect((await state()).mode).toBe('place')
  await clickAt(6.5, 1)
  await expect(page.getByTestId('notice')).toContainText('That spot is outside the plot.')
  expect(await count()).toBe(2)
})

test('Esc stops placing', async () => {
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await state()).mode).toBe('select')
  await expect(page.getByTestId('place-bench')).not.toHaveClass(/active/)
  expect(await count()).toBe(2)
})

test('clicking a bench selects it and shows its fields', async () => {
  const b = await bench()
  await clickAt(b.position.x, b.position.z, SEAT)
  await expect.poll(async () => (await state()).selected).toBe(b.id)
  await expect(page.getByTestId('item-width')).toBeVisible()
})

test('dragging the bench 1 m moves it by 1 m', async () => {
  const b = await bench()
  const from = await toScreen(b.position.x, SEAT, b.position.z)
  const to = await toScreen(b.position.x + 1, SEAT, b.position.z)
  await drag(from, to)
  await expect.poll(async () => (await bench()).position.x).toBeCloseTo(b.position.x + 1, 5)
  expect((await bench()).position.z).toBeCloseTo(b.position.z, 5)
})

test('dragging the rotate ring rotates in 15 degree steps', async () => {
  const b = await bench()
  const r = Math.max(b.width, b.depth) / 2 + 0.3
  const ringY = GROUND + 0.05
  const from = await toScreen(b.position.x + r, ringY, b.position.z)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) {
    const a = (Math.PI / 2) * (i / 12)
    const q = await toScreen(b.position.x + r * Math.cos(a), ringY, b.position.z - r * Math.sin(a))
    await page.mouse.move(q.x, q.y)
  }
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
  const rot = (await bench()).rotation
  expect(rot).not.toBe(0)
  expect(((rot % 15) + 15) % 15).toBeCloseTo(0, 6)
})

test('typing a width updates the bench', async () => {
  const input = page.getByTestId('item-width')
  await input.fill('2')
  await input.press('Enter')
  await expect.poll(async () => (await bench()).width).toBeCloseTo(2, 5)
})

test('Duplicate adds a copy and the Delete key removes it', async () => {
  await page.getByTestId('duplicate-object').click()
  await expect.poll(count).toBe(3)
  // The copy is selected; focus is on the button, not a text field, so Delete reaches the shortcut.
  await page.keyboard.press('Delete')
  await expect.poll(count).toBe(2)
})

test('Ctrl+Z and Ctrl+Y undo and redo, and so do the toolbar buttons', async () => {
  await page.keyboard.press('Control+z')
  await expect.poll(count).toBe(3)
  await page.keyboard.press('Control+y')
  await expect.poll(count).toBe(2)
  await page.getByTestId('undo').click()
  await expect.poll(count).toBe(3)
  await page.getByTestId('redo').click()
  await expect.poll(count).toBe(2)
})

test('a bench in the walking line stops the walker short of it', async () => {
  // Bench across the line from the back door, centred at (0, -1), length along x: near face at z = -1.3.
  await page.keyboard.press('Escape')
  await page.getByTestId('place-bench').click()
  await clickAt(0, -1)
  await expect.poll(count).toBe(3)
  await page.keyboard.press('Escape')
  const placed = (await state()).objects.find((o) => Math.abs(o.position.x) < 0.01 && Math.abs(o.position.z + 1) < 0.01)!
  expect(placed.rotation).toBe(0)
  await page.keyboard.press('Escape') // deselect
  await page.keyboard.press('w')
  await expect(page.getByTestId('walk-overlay')).toBeVisible()
  await page.waitForFunction(() => {
    const c = (window as unknown as { __gardenCamera: { z: number } }).__gardenCamera
    return Math.abs(c.z + 3.5) < 0.1
  })
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(2000)
  await page.keyboard.up('ArrowUp')
  const z = await page.evaluate(() => (window as unknown as { __gardenCamera: { z: number } }).__gardenCamera.z)
  expect(z).toBeGreaterThan(-3.5) // it did walk
  expect(z).toBeLessThanOrEqual(-1.3 - 0.25 + 0.01)
  // Leave walk mode.
  await page.keyboard.press('Escape')
  const overlay = page.getByTestId('walk-overlay')
  if (await overlay.isVisible()) {
    await page.waitForTimeout(300)
    if (await overlay.isVisible()) await page.evaluate(() => document.exitPointerLock())
  }
  await expect(overlay).toBeHidden()
})
