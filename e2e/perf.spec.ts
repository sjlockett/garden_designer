import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

type Hook = { loadStress(): void; store: { getState(): { objects: unknown[] } } }

const MIN_FPS = 55
const SECONDS = 5

test.beforeAll(async () => {
  app = await electron.launch({ args: ['.'] })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  await page.waitForFunction(() => (window as unknown as { __gardenCamera?: unknown }).__gardenCamera !== undefined)
  // Real mouse movement while the mouse is captured would turn the walker (see walk.spec.ts).
  await page.evaluate(() => {
    document.addEventListener(
      'mousemove',
      (e) => {
        if (document.pointerLockElement !== null) e.stopImmediatePropagation()
      },
      true
    )
  })
  await page.waitForFunction(() => (window as unknown as { __gardenTest?: unknown }).__gardenTest !== undefined)
  await page.evaluate(() => (window as unknown as { __gardenTest: Hook }).__gardenTest.loadStress())
  await expect.poll(() => page.evaluate(() => (window as unknown as { __gardenTest: Hook }).__gardenTest.store.getState().objects.length)).toBe(2300)
})

test.afterAll(async () => {
  await app?.close()
})

/** Frames per second: requestAnimationFrame callbacks counted in the page over `SECONDS`. */
async function fps(): Promise<number> {
  return page.evaluate(
    (ms) =>
      new Promise<number>((resolve) => {
        let frames = 0
        const start = performance.now()
        const tick = (now: number) => {
          frames++
          if (now - start >= ms) resolve((frames * 1000) / (now - start))
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    SECONDS * 1000
  )
}

const overlay = () => page.getByTestId('walk-overlay')

test('orbit view holds the frame rate', async () => {
  await page.waitForTimeout(1000) // let the first frames with the new objects settle
  const f = await fps()
  console.log(`PERF orbit: ${f.toFixed(1)} fps`)
  expect(f).toBeGreaterThanOrEqual(MIN_FPS)
})

test('top view holds the frame rate', async () => {
  await page.getByTestId('top-view').click()
  await page.waitForTimeout(1000)
  const f = await fps()
  console.log(`PERF top: ${f.toFixed(1)} fps`)
  expect(f).toBeGreaterThanOrEqual(MIN_FPS)
  await page.getByTestId('top-view').click()
})

test('walk view holds the frame rate while walking', async () => {
  await page.keyboard.press('w')
  await expect(overlay()).toBeVisible()
  await page.waitForTimeout(500)
  const cam = () =>
    page.evaluate(() => {
      const c = (window as unknown as { __gardenCamera: { x: number; y: number; z: number } }).__gardenCamera
      return { x: c.x, z: c.z }
    })
  const before = await cam()
  await page.keyboard.down('ArrowUp')
  const f = await fps()
  await page.keyboard.up('ArrowUp')
  const after = await cam()
  const moved = Math.hypot(after.x - before.x, after.z - before.z)
  console.log(`PERF walk moved: ${moved.toFixed(1)} m`)
  expect(moved).toBeGreaterThan(1)
  console.log(`PERF walk: ${f.toFixed(1)} fps`)
  await page.keyboard.press('Escape')
  if (await overlay().isVisible()) {
    await page.waitForTimeout(300)
    if (await overlay().isVisible()) await page.evaluate(() => document.exitPointerLock())
  }
  await expect(overlay()).toBeHidden()
  expect(f).toBeGreaterThanOrEqual(MIN_FPS)
})
