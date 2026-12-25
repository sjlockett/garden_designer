import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

const GROUND = -0.15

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
  await page.getByTestId('tab-objects').click()
})

test.afterAll(async () => {
  await closeApp(app)
})

type Obj = { id: string; form?: string; type?: string; position: { x: number; z: number } }
type Pond = { id: string; name: string; outline: { x: number; z: number }[] }
type Snap = { mode: string; objects: Obj[]; ponds: Pond[]; selected: string | null; notice: string | null; dragging: boolean }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, objects: s.objects, ponds: s.ponds, selected: s.selectedPondId, notice: s.notice, dragging: s.dragging }
  })
const count = async () => (await state()).ponds.length

/** Start each test from an empty garden (and empty undo history), keeping the plot, ground and house. */
async function clearGarden() {
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const store = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store
    const s = store.getState()
    s.loadDesign({ boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: [], house: s.house, areas: [], ponds: [], lines: [], objects: [] })
  })
  await expect.poll(count).toBe(0)
}

const toScreen = (x: number, y: number, z: number) =>
  page.evaluate(
    ([a, b, c]) => (window as unknown as { __gardenTest: { toScreen(x: number, y: number, z: number): { x: number; y: number } } }).__gardenTest.toScreen(a, b, c),
    [x, y, z] as const
  )

async function clickAt(x: number, z: number, y = GROUND) {
  const p = await toScreen(x, y, z)
  await page.mouse.click(p.x, p.y)
}

const cameraZ = () => page.evaluate(() => (window as unknown as { __gardenCamera: { z: number } }).__gardenCamera.z)

/**
 * Walk forward from the start spot (just outside the back door, facing +z) until `done(z)` holds for the camera's z,
 * polling rather than waiting a fixed time, and return where the camera ends.
 */
async function walkForwardUntil(done: (z: number, previous: number) => boolean): Promise<number> {
  await page.keyboard.press('w')
  const overlay = page.getByTestId('walk-overlay')
  await expect(overlay).toBeVisible()
  await page.waitForFunction(() => {
    const c = (window as unknown as { __gardenCamera: { z: number } }).__gardenCamera
    return Math.abs(c.z + 3.5) < 0.1
  })
  await page.keyboard.down('ArrowUp')
  let previous = await cameraZ()
  await expect
    .poll(
      async () => {
        const z = await cameraZ()
        const ok = done(z, previous)
        previous = z
        return ok
      },
      { intervals: [250], timeout: 20_000 }
    )
    .toBe(true)
  await page.keyboard.up('ArrowUp')
  const z = await cameraZ()
  // Leave walk mode; if Esc only released the mouse, finish leaving it.
  await page.keyboard.press('Escape')
  try {
    await expect(overlay).toBeHidden({ timeout: 1000 })
  } catch {
    await page.evaluate(() => document.exitPointerLock())
    await expect(overlay).toBeHidden()
  }
  return z
}

type Point = { x: number; z: number }

const rect = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 }
]

async function clickOutline(outline: Point[]) {
  for (const p of outline) await clickAt(p.x, p.z)
  await page.keyboard.press('Enter')
}

async function drawPond(outline: Point[]) {
  const before = await count()
  await page.getByTestId('draw-pond').click()
  await clickOutline(outline)
  await expect.poll(count, { message: 'drawing a pond' }).toBe(before + 1)
}

/** The water of a default pond on the default flat ground. */
const WATER = GROUND - 0.05

async function drag(from: Point, to: Point, y: number) {
  const a = await toScreen(from.x, y, from.z)
  const b = await toScreen(to.x, y, to.z)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10)
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
}

test('draw a pond, plant it, and move it with its plants; undo puts both back', async () => {
  await clearGarden()
  await drawPond(rect(-1, 0, 2, 2.5))
  await expect(page.getByTestId('pond-editor')).toBeVisible()
  await page.getByTestId('place-lily').click()
  await clickAt(1, 1, WATER)
  await page.getByTestId('place-reeds').click()
  // The middle is too deep for reeds.
  await clickAt(0.5, 1.5, WATER)
  await expect(page.getByTestId('notice')).toContainText('too deep for reeds')
  await page.keyboard.press('Escape')
  expect((await state()).objects.map((o) => [o.form, o.position])).toEqual([['lily', { x: 1, z: 1 }]])

  await clickAt(0, 1.5, WATER)
  await expect.poll(async () => (await state()).selected).not.toBeNull()
  await drag({ x: 0, z: 1.5 }, { x: 0.5, z: 1.5 }, WATER)
  await expect.poll(async () => (await state()).ponds[0].outline[0]).toEqual({ x: -0.5, z: 0 })
  expect((await state()).objects[0].position).toEqual({ x: 1.5, z: 1 })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await state()).ponds[0].outline[0]).toEqual({ x: -1, z: 0 })
  expect((await state()).objects[0].position).toEqual({ x: 1, z: 1 })
})

test('drag a corner to reshape a pond', async () => {
  await clearGarden()
  await drawPond(rect(-1, 0, 1, 2))
  await drag({ x: 1, z: 2 }, { x: 2, z: 2.5 }, GROUND + 0.08)
  await expect.poll(async () => (await state()).ponds[0].outline[2]).toEqual({ x: 2, z: 2.5 })
})

test('a pond too close to the boundary is refused and the drawing stays open', async () => {
  await clearGarden()
  await page.getByTestId('draw-pond').click()
  await clickOutline(rect(3, 0, 5, 2))
  await expect(page.getByTestId('notice')).toContainText('goes outside the plot')
  expect(await state()).toMatchObject({ mode: 'draw-pond', ponds: [] })
  await page.keyboard.press('Escape')
})

test('water stops the walker', async () => {
  await clearGarden()
  await drawPond(rect(-2, 0, 2, 2))
  const z = await walkForwardUntil((now, before) => now > -1 && Math.abs(now - before) < 1e-3)
  expect(z).toBeGreaterThan(-0.35)
  expect(z).toBeLessThan(-0.2)
})

test('a deck over the pond carries the walker across', async () => {
  await clearGarden()
  await drawPond(rect(-2, 0, 2, 1.5))
  await page.getByTestId('draw-decking').click()
  await clickOutline(rect(-1, -0.5, 1, 2))
  await expect(page.getByTestId('area-editor')).toBeVisible()
  expect(await walkForwardUntil((now) => now > 2)).toBeGreaterThan(2)
})
