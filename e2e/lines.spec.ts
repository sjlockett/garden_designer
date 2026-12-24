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

type Obj = { id: string }
type Line = { id: string; type: string; name: string; closed: boolean; height: number; points: { x: number; z: number }[] }
type Snap = { mode: string; objects: Obj[]; lines: Line[]; selected: string | null; notice: string | null; dragging: boolean }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, objects: s.objects, lines: s.lines, selected: s.selectedLineId, notice: s.notice, dragging: s.dragging }
  })
const count = async () => (await state()).lines.length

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

async function drawLine(type: string, points: Point[], loop = false) {
  const before = await count()
  await page.getByTestId(`draw-${type}`).click()
  for (const p of loop ? [...points, points[0]] : points) await clickAt(p.x, p.z)
  if (!loop) await page.keyboard.press('Enter')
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

test('draw one of each kind of line, and a loop', async () => {
  await clearGarden()
  await drawLine('fence', [{ x: -3, z: 0 }, { x: -1, z: 0 }, { x: -1, z: 2 }])
  await expect(page.getByTestId('line-editor')).toBeVisible()
  await drawLine('wall', [{ x: 1, z: 0 }, { x: 3, z: 0 }])
  await drawLine('hedge', [{ x: 1, z: 1 }, { x: 3, z: 1 }, { x: 3, z: 3 }], true)
  const { lines, mode, selected } = await state()
  expect(lines.map((l) => [l.name, l.closed, l.points.length])).toEqual([['Fence 1', false, 3], ['Garden wall 1', false, 2], ['Hedge 1', true, 3]])
  expect(mode).toBe('select')
  expect(selected).toBe(lines[2].id)
})

test('move a selected fence and reshape it by its end; undo puts it back', async () => {
  await clearGarden()
  await drawLine('fence', [{ x: -2, z: 1 }, { x: 2, z: 1 }])
  await drag({ x: 0, z: 1 }, { x: 0, z: 2 }, GROUND + 0.9)
  await expect.poll(async () => (await state()).lines[0].points).toEqual([{ x: -2, z: 2 }, { x: 2, z: 2 }])
  await drag({ x: 2, z: 2 }, { x: 3, z: 0 }, GROUND + 0.05)
  await expect.poll(async () => (await state()).lines[0].points).toEqual([{ x: -2, z: 2 }, { x: 3, z: 0 }])
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await state()).lines[0].points).toEqual([{ x: -2, z: 1 }, { x: 2, z: 1 }])
})

test('clicking a fence selects it, clicking the lawn deselects, and an unselected fence stays put', async () => {
  await clearGarden()
  await drawLine('fence', [{ x: -2, z: 1 }, { x: 2, z: 1 }])
  const { id } = (await state()).lines[0]
  await clickAt(0, 3)
  await expect.poll(async () => (await state()).selected).toBeNull()
  await drag({ x: 0, z: 1 }, { x: 0.5, z: 1.5 }, GROUND + 0.9)
  expect((await state()).lines[0].points).toEqual([{ x: -2, z: 1 }, { x: 2, z: 1 }])
  await clickAt(0, 1, GROUND + 0.9)
  await expect.poll(async () => (await state()).selected).toBe(id)
})

test('a line through steps is refused and the drawing stays open', async () => {
  await clearGarden()
  await page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    const outline = [{ x: -2, z: -3 }, { x: 2, z: -3 }, { x: 2, z: -1 }, { x: -2, z: -1 }]
    const terrace = { id: 't1', name: 'Patio', outline, height: 0.45, surface: 'paving', flights: [{ id: 'f1', edgeIndex: 2, offset: 1, width: 2 }] }
    s.loadDesign({ boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: [terrace], house: s.house, areas: [], ponds: [], lines: [], objects: [] })
  })
  await page.getByTestId('draw-fence').click()
  await clickAt(-3, -0.5)
  await clickAt(3, -0.5)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('notice')).toContainText('That line crosses a flight of steps.')
  expect(await state()).toMatchObject({ mode: 'draw-line', lines: [] })
  await page.keyboard.press('Escape')
})

test('a fence stops the walker', async () => {
  await clearGarden()
  await drawLine('fence', [{ x: -3, z: 0 }, { x: 3, z: 0 }])
  const z = await walkForwardUntil((now, before) => now > -1 && Math.abs(now - before) < 1e-3)
  // The fence's near face is at -0.05, and the walker is 0.25 m in radius.
  expect(z).toBeGreaterThan(-0.4)
  expect(z).toBeLessThan(-0.25)
})
