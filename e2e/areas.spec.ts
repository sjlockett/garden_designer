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

type Obj = {
  id: string
  kind: 'plant' | 'item'
  type?: string
  form?: string
  position: { x: number; z: number }
  rotation: number
  width: number
  depth: number
}
type Area = { id: string; type: string; name: string; outline: { x: number; z: number }[] }
type Snap = { mode: string; objects: Obj[]; areas: Area[]; selected: string | null; notice: string | null; dragging: boolean }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, objects: s.objects, areas: s.areas, selected: s.selectedAreaId, notice: s.notice, dragging: s.dragging }
  })
const count = async () => (await state()).areas.length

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

async function drawArea(type: string, outline: Point[]) {
  const before = await count()
  await page.getByTestId(`draw-${type}`).click()
  await clickOutline(outline)
  await expect.poll(count, { message: `drawing ${type}` }).toBe(before + 1)
}

async function drag(from: Point, to: Point, y: number) {
  const a = await toScreen(from.x, y, from.z)
  const b = await toScreen(to.x, y, to.z)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10)
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
}

/** The rim of a default raised bed on the default flat ground. */
const RIM = GROUND + 0.4

test('draw one of each kind of area', async () => {
  await clearGarden()
  await drawArea('raised-bed', rect(-4, -1, -2, 0))
  await drawArea('border', rect(-4, 1, -2, 2))
  await drawArea('path', rect(-1, -2, 0, 3))
  await drawArea('gravel', rect(-1, 1, 2, 2))
  await drawArea('decking', rect(1, -3, 4, -1))
  const { areas, mode, selected } = await state()
  expect(areas.map((a) => a.type)).toEqual(['raised-bed', 'border', 'path', 'gravel', 'decking'])
  expect(mode).toBe('select')
  expect(selected).toBe(areas[4].id)
  await expect(page.getByTestId('area-name')).toHaveValue('Decking 1')
  // Where gravel overlaps the path, a click picks the one drawn last; elsewhere on the path, the path.
  await clickAt(-0.5, 1.5)
  await expect.poll(async () => (await state()).selected).toBe(areas[3].id)
  await clickAt(-0.5, 0.5)
  await expect.poll(async () => (await state()).selected).toBe(areas[2].id)
  if (process.env['AREA_SHOTS']) await shots()
})

/** Pictures of the current garden for checking by eye: AREA_SHOTS=<folder>. */
async function shots() {
  const dir = process.env['AREA_SHOTS']!
  await page.keyboard.press('Escape')
  await page.screenshot({ path: `${dir}/orbit.png` })
  await page.getByTestId('top-view').click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${dir}/top.png` })
  await page.getByTestId('top-view').click()
  await page.waitForTimeout(500)
}

test('a bed takes its plant along when moved, and undo puts both back', async () => {
  await clearGarden()
  await drawArea('raised-bed', rect(-3, 0, -1, 2))
  await page.getByTestId('place-perennial').click()
  await clickAt(-2.5, 0.5, RIM - 0.05)
  await expect.poll(async () => (await state()).objects.length).toBe(1)
  await page.keyboard.press('Escape')
  const plant = (await state()).objects[0].position
  // The middle of the bed, clear of its corner handles.
  await clickAt(-2, 1, RIM - 0.05)
  await expect.poll(async () => (await state()).selected).toBe((await state()).areas[0].id)

  await drag({ x: -2, z: 1 }, { x: 1, z: 1 }, RIM - 0.05)
  const moved = await state()
  expect(moved.areas[0].outline).toEqual(rect(0, 0, 2, 2))
  expect(moved.objects[0].position).toEqual({ x: plant.x + 3, z: plant.z })
  await page.getByTestId('undo').click()
  await expect.poll(async () => (await state()).areas[0].outline).toEqual(rect(-3, 0, -1, 2))
  expect((await state()).objects[0].position).toEqual(plant)
})

test('drag a corner to reshape an area', async () => {
  await clearGarden()
  await drawArea('path', rect(-1, 0, 1, 1))
  await drag({ x: 1, z: 1 }, { x: 2, z: 2 }, GROUND)
  await expect.poll(async () => (await state()).areas[0].outline[2]).toEqual({ x: 2, z: 2 })
})

test('an unselected area lets the view turn instead of moving', async () => {
  await clearGarden()
  await drawArea('path', rect(-3, -1, 3, 3))
  await page.keyboard.press('Escape')
  const before = await cameraZ()
  await drag({ x: 0, z: 1 }, { x: 2, z: 1 }, GROUND)
  expect((await state()).areas[0].outline).toEqual(rect(-3, -1, 3, 3))
  await expect.poll(async () => Math.abs((await cameraZ()) - before)).toBeGreaterThan(0.05)
  // Turn back, so later tests see the garden from the usual side.
  await drag({ x: 2, z: 1 }, { x: 0, z: 1 }, GROUND)
})

test('an outline across a terrace edge is refused and the drawing stays open', async () => {
  await clearGarden()
  await page.getByTestId('draw-terrace').click()
  await clickOutline(rect(-3, -1, 0, 1))
  await page.getByTestId('tab-objects').click()
  await page.getByTestId('draw-gravel').click()
  await clickOutline(rect(-1, 0, 2, 2))
  await expect(page.getByTestId('notice')).toContainText('crosses the edge of a terrace')
  expect(await state()).toMatchObject({ mode: 'draw-area', areas: [] })
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await state()).mode).toBe('select')
})

test('a raised bed stops the walker; a deck lifts them', async () => {
  await clearGarden()
  await drawArea('raised-bed', rect(-2, -1.5, 2, 0))
  await page.keyboard.press('Escape')
  const blocked = await walkForwardUntil((z, previous) => z > -3.3 && Math.abs(z - previous) < 0.001)
  expect(blocked).toBeGreaterThan(-3.5)
  expect(blocked).toBeLessThanOrEqual(-1.5 - 0.25 + 0.01)

  await clearGarden()
  await drawArea('decking', rect(-2, -2, 2, 4))
  await page.keyboard.press('Escape')
  const cameraY = () => page.evaluate(() => (window as unknown as { __gardenCamera: { y: number } }).__gardenCamera.y)
  await page.evaluate(() => {
    const w = window as unknown as { __gardenCamera: { y: number; z: number }; __top: number }
    w.__top = -Infinity
    const tick = () => {
      if (w.__gardenCamera.z > 0 && w.__gardenCamera.z < 3 && w.__gardenCamera.y < 2.5) w.__top = Math.max(w.__top, w.__gardenCamera.y)
      requestAnimationFrame(tick)
    }
    tick()
  })
  await walkForwardUntil((z) => z > 1.5)
  const highest = await page.evaluate(() => (window as unknown as { __top: number }).__top)
  expect(highest).toBeCloseTo(GROUND + 0.1 + 1.65, 1)
  // Back in the orbit view: poll, as the camera probe is only written on the next frame.
  await expect.poll(cameraY).toBeGreaterThan(highest)
})
