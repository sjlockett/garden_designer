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
type Snap = { mode: string; objects: Obj[]; selected: string | null; dragging: boolean }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, objects: s.objects, selected: s.selectedObjectId, dragging: s.dragging }
  })
const count = async () => (await state()).objects.length
const shed = async () => (await state()).objects.find((o) => o.kind === 'item' && o.type === 'shed')

/** Start each test from an empty garden (and empty undo history), keeping the plot, ground and house. */
async function clearObjects() {
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const store = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store
    const s = store.getState()
    s.loadDesign({ boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: s.terraces, house: s.house, areas: [], ponds: [], lines: [], objects: [] })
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

/** Drag a catalogue button onto the ground point (x, z), with Playwright's HTML drag and drop. */
async function dropFromCatalogue(id: string, x: number, z: number) {
  const canvas = page.locator('[data-testid="viewport"] canvas')
  const box = (await canvas.boundingBox())!
  const p = await toScreen(x, GROUND, z)
  await page.getByTestId(`place-${id}`).dragTo(canvas, { targetPosition: { x: p.x - box.x, y: p.y - box.y } })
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

/** Where each catalogue entry goes on the 10 x 8 m default plot (x -5..5, z -4..4, house along z = -4). */
const LAYOUT: { id: string; x: number; z: number }[] = [
  { id: 'summerhouse', x: -3, z: 2.5 },
  { id: 'shed', x: 0.5, z: 3 },
  { id: 'greenhouse', x: 3.5, z: 3 },
  { id: 'pergola', x: -3, z: -2 },
  { id: 'bench', x: 0.5, z: 0.5 },
  { id: 'table', x: 3.5, z: 0.5 },
  { id: 'chair', x: 3.5, z: -1 },
  { id: 'lounger', x: 3, z: -2.5 },
  { id: 'parasol', x: 1, z: -1.5 },
  { id: 'tree', x: -1, z: -3 },
  { id: 'shrub', x: 1.5, z: -3 },
  { id: 'perennial', x: -1, z: 1 },
  { id: 'grass', x: 4.5, z: -1 },
]
const PLANTS = ['tree', 'shrub', 'perennial', 'grass']

test('place one of each catalogue item by clicking', async () => {
  for (const [k, { id, x, z }] of LAYOUT.entries()) {
    await page.getByTestId(`place-${id}`).click()
    await expect(page.getByTestId(`place-${id}`)).toHaveAttribute('aria-pressed', 'true')
    await clickAt(x, z)
    await expect.poll(count, { message: `placing ${id}` }).toBe(k + 1)
  }
  await page.keyboard.press('Escape')
  const { objects } = await state()
  expect(objects).toHaveLength(13)
  for (const { id, x, z } of LAYOUT) {
    const o = objects.find((q) => q.position.x === x && q.position.z === z)
    expect(o, id).toBeDefined()
    if (PLANTS.includes(id)) expect([o!.kind, o!.form]).toEqual(['plant', id])
    else expect([o!.kind, o!.type]).toEqual(['item', id])
  }
})

test('drag Shed from the catalogue onto the plot places and selects it', async () => {
  await clearObjects()
  await dropFromCatalogue('shed', 0, 1)
  await expect.poll(count).toBe(1)
  const s = (await shed())!
  expect(s.position).toEqual({ x: 0, z: 1 })
  expect((await state()).selected).toBe(s.id)
  await expect(page.getByTestId('item-width')).toBeVisible()
})

test('undo removes a dropped shed', async () => {
  await clearObjects()
  await dropFromCatalogue('shed', 0, 1)
  await expect.poll(count).toBe(1)
  await page.getByTestId('undo').click()
  await expect.poll(count).toBe(0)
})

test('rotate and resize a shed', async () => {
  await clearObjects()
  await dropFromCatalogue('shed', 0, 1)
  await expect.poll(count).toBe(1)
  const s = (await shed())!
  expect((await state()).selected).toBe(s.id)

  // Drag the ring a quarter turn anticlockwise (seen from above).
  const r = Math.max(s.width, s.depth) / 2 + 0.3
  const ringY = GROUND + 0.05
  const from = await toScreen(s.position.x + r, ringY, s.position.z)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) {
    const a = (Math.PI / 2) * (i / 12)
    const q = await toScreen(s.position.x + r * Math.cos(a), ringY, s.position.z - r * Math.sin(a))
    await page.mouse.move(q.x, q.y)
  }
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
  const rot = (await shed())!.rotation
  expect(rot).not.toBe(0)
  expect(((rot % 15) + 15) % 15).toBeCloseTo(0, 6)

  const input = page.getByTestId('item-width')
  await input.fill('3')
  await input.press('Enter')
  await expect.poll(async () => (await shed())!.width).toBeCloseTo(3, 5)
  expect((await shed())!.rotation).toBe(rot)
})

test('walking into a shed stops the walker; walking under the pergola does not', async () => {
  // A shed across the line from the back door, centred at (0, -0.5): its near face is at z = -1.4.
  await clearObjects()
  await page.getByTestId('place-shed').click()
  await clickAt(0, -0.5)
  await expect.poll(count).toBe(1)
  await page.keyboard.press('Escape') // stop placing
  await page.keyboard.press('Escape') // deselect
  // Walk until the walker has moved and then stopped (no progress over one poll interval).
  const blocked = await walkForwardUntil((z, previous) => z > -3.3 && Math.abs(z - previous) < 0.001)
  expect(blocked).toBeGreaterThan(-3.5) // it did walk
  expect(blocked).toBeLessThanOrEqual(-1.4 - 0.25 + 0.01)

  // A pergola over the same line, centred at (0, -1.5) and spanning z -3..0, with its posts well to either side.
  await clearObjects()
  await page.getByTestId('place-pergola').click()
  await clickAt(0, -1.5)
  await expect.poll(count).toBe(1)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  // Walk until out past the pergola's far side (z = 0); the poll times out if a post or beam stops the walker.
  const through = await walkForwardUntil((z) => z > 0.3)
  expect(through).toBeGreaterThan(0)
})
