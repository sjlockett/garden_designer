import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

const GROUND = -0.15

test.beforeAll(async () => {
  app = await electron.launch({ args: ['.'] })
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
  await app?.close()
})

type P3 = { x: number; y: number; z: number }
type Snap = { mode: string; tape: P3[]; dragging: boolean; notice: string | null }

const state = (): Promise<Snap> =>
  page.evaluate(() => {
    const s = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store.getState()
    return { mode: s.mode, tape: s.tape, dragging: s.dragging, notice: s.notice }
  })

/** Start from this garden (and empty undo history), keeping the plot, ground and house. */
async function setGarden(parts: Record<string, unknown> = {}) {
  await page.evaluate((extra) => {
    const store = (window as unknown as { __gardenTest: { store: { getState(): any } } }).__gardenTest.store
    const s = store.getState()
    s.loadDesign({ boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: [], house: s.house, areas: [], ponds: [], lines: [], objects: [], ...extra })
  }, parts)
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

type Point = { x: number; z: number }

const rect = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  { x: x0, z: z0 },
  { x: x1, z: z0 },
  { x: x1, z: z1 },
  { x: x0, z: z1 }
]

async function drag(from: Point, to: Point, y: number) {
  const a = await toScreen(from.x, y, from.z)
  const b = await toScreen(to.x, y, to.z)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10)
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
}


const labels = (id: string) => page.getByTestId(id).allTextContents()
const bench = (x: number, z: number) => ({ id: 'i1', name: 'Bench 1', kind: 'item', type: 'bench', position: { x, z }, rotation: 0, width: 1.5, depth: 0.6, height: 0.85 })

/** Move the pointer `off` pixels from a spot, so the tape has to catch it. */
async function near(x: number, y: number, z: number, off = 5) {
  const p = await toScreen(x, y, z)
  return { x: p.x + off, y: p.y - off }
}

test('measure between two plot corners, which the tape catches from a few pixels away', async () => {
  await setGarden()
  await page.getByTestId('measure').click()
  const a = await near(-5, GROUND, 4)
  const b = await near(5, GROUND, 4)
  await page.mouse.click(a.x, a.y)
  await page.mouse.move(b.x, b.y)
  // The label follows the pointer before the second click.
  await expect(page.getByTestId('tape-label')).toHaveText('10.00 m')
  await page.mouse.click(b.x, b.y)
  await expect.poll(async () => (await state()).tape).toEqual([{ x: -5, y: GROUND, z: 4 }, { x: 5, y: GROUND, z: 4 }])

  // It stays when the view changes; Esc clears it, and Esc again puts the tape away.
  await page.keyboard.press('t')
  await expect(page.getByTestId('tape-label')).toHaveText('10.00 m')
  await page.keyboard.press('t')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('tape-label')).toHaveCount(0)
  expect((await state()).mode).toBe('measure')
  await page.keyboard.press('Escape')
  expect((await state()).mode).toBe('select')
})

test('a terrace edge to the ground below gives the height difference', async () => {
  await setGarden({ terraces: [{ id: 't1', name: 'Patio', outline: rect(-5, -4, 5, -1), height: 0.3, surface: 'paving', flights: [] }] })
  await page.keyboard.press('m')
  await clickAt(5, -1, 0.3)
  await clickAt(5, 4)
  await expect(page.getByTestId('tape-label')).toHaveText('5.00 m · 45 cm lower')
  await page.keyboard.press('m')
  expect(await state()).toMatchObject({ mode: 'select', tape: [] })
})

test('a selected bed shows its edge lengths, live while a corner is dragged', async () => {
  await setGarden({ areas: [{ id: 'a1', name: 'Path 1', type: 'path', outline: rect(-1, 0, 1, 2.5) }] })
  await clickAt(0, 1)
  await expect.poll(() => labels('size-label')).toEqual(['2.00 m', '2.50 m', '2.00 m', '2.50 m'])
  const from = await toScreen(1, GROUND + 0.05, 2.5)
  const to = await toScreen(2, GROUND + 0.05, 2.5)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await expect.poll(async () => (await labels('size-label'))[2]).toBe('3.00 m')
  await page.mouse.up()
  await expect.poll(async () => (await state()).dragging).toBe(false)
  await expect.poll(async () => (await labels('size-label'))[2]).toBe('3.00 m')
})

test('dragging a bench shows the gaps around it; letting go shows its size', async () => {
  await setGarden({ objects: [bench(0, 1), { ...bench(3, 1), id: 'i2', name: 'Bench 2' }] })
  const y = GROUND + 0.45
  const from = await toScreen(0, y, 1)
  const to = await toScreen(0.5, y, 1)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await expect.poll(() => labels('gap-label')).toEqual(['1.00 m', '4.75 m', '2.70 m', '4.70 m'])
  await page.mouse.up()
  await expect(page.getByTestId('gap-label')).toHaveCount(0)
  await expect.poll(() => labels('size-label')).toEqual(['1.50 m', '60 cm'])
})
