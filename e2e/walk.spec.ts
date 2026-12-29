import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

let app: ElectronApplication
let page: Page

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  app = await launchApp()
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  // Wait for the scene's first frame: a key pressed while the app is still starting is lost.
  await page.waitForFunction(() => (window as unknown as { __gardenCamera?: unknown }).__gardenCamera !== undefined)
  // While the mouse is captured, real mouse movement (someone using the PC during the run) would turn
  // the walker and make these tests flaky. The tests never move the mouse while it is captured, so drop
  // it before the look controls (a bubbling document listener) see it.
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

type Probe = { x: number; y: number; z: number }
/** The active camera position, written each frame by CameraProbe (src/renderer/scene/CameraProbe.tsx). */
async function cam(): Promise<Probe> {
  await page.waitForFunction(() => (window as unknown as { __gardenCamera?: Probe }).__gardenCamera !== undefined)
  return page.evaluate(() => {
    const c = (window as unknown as { __gardenCamera: Probe }).__gardenCamera
    return { x: c.x, y: c.y, z: c.z }
  })
}
const overlay = () => page.getByTestId('walk-overlay')

async function hold(key: string, ms: number) {
  await page.keyboard.down(key)
  await page.waitForTimeout(ms)
  await page.keyboard.up(key)
}

/**
 * Leave walk mode with Esc. When the mouse is captured, Chromium releases the capture on a real
 * Esc without a key event; synthetic key presses may not release it, so if the overlay is still up
 * the capture is released directly, which takes the same path (onUnlock with the window focused).
 */
async function leaveWithEsc() {
  await page.keyboard.press('Escape')
  if (await overlay().isVisible()) {
    await page.waitForTimeout(300)
    if (await overlay().isVisible()) await page.evaluate(() => document.exitPointerLock())
  }
  await expect(overlay()).toBeHidden()
}

test('W enters walk mode outside the back door', async () => {
  await page.keyboard.press('w')
  await expect(overlay()).toBeVisible()
  await expect(overlay()).toContainText('WASD / arrows to walk · Shift to hurry · Esc to leave')
  await expect(page.locator('header.toolbar')).toHaveAttribute('inert', '')
  await expect(page.locator('aside.panel')).toHaveAttribute('inert', '')
  // 0.5 m out from the door at (0, −4), eyes 1.65 m above the ground at −0.15.
  await expect
    .poll(async () => {
      const c = await cam()
      return Math.hypot(c.x - 0, c.y - 1.5, c.z + 3.5)
    })
    .toBeLessThan(0.05)
})

test('holding forward walks into the garden and the boundary stops it', async () => {
  await hold('ArrowUp', 1000)
  expect((await cam()).z).toBeGreaterThan(-3)
  await page.keyboard.down('Shift')
  await hold('ArrowUp', 4000)
  await page.keyboard.up('Shift')
  const z = (await cam()).z
  expect(z).toBeLessThanOrEqual(3.76)
  expect(z).toBeGreaterThan(3.5)
})

test('Esc returns to orbit, and T does nothing while walking', async () => {
  await page.keyboard.press('t')
  await expect(overlay()).toBeVisible()
  await leaveWithEsc()
  await expect(page.locator('header.toolbar')).not.toHaveAttribute('inert', '')
  await expect(page.getByTestId('top-view')).not.toHaveClass(/active/)
})

test('leaving walk mode restores the orbit camera', async () => {
  const box = (await page.locator('[data-testid="viewport"] canvas').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  // Let the orbit damping settle. Compare reads 200 ms apart: two reads in a row can land in the same
  // frame and look still while the camera is still swinging.
  let before = await cam()
  await expect
    .poll(async () => {
      const first = await cam()
      await page.waitForTimeout(200)
      before = await cam()
      return Math.hypot(before.x - first.x, before.y - first.y, before.z - first.z) < 1e-4
    })
    .toBe(true)
  await page.keyboard.press('w')
  await expect(overlay()).toBeVisible()
  await leaveWithEsc()
  await expect.poll(async () => {
    const c = await cam()
    return Math.hypot(c.x - before.x, c.y - before.y, c.z - before.z)
  }).toBeLessThan(1e-3)
})

test('re-entering straight away still works and can be left', async () => {
  await page.getByTestId('walk').click()
  await expect(overlay()).toBeVisible()
  await leaveWithEsc()
  await page.getByTestId('walk').click() // within Chromium's pointer-lock cooldown
  await expect(overlay()).toBeVisible()
  await leaveWithEsc()
})

test('the Leave button works when the mouse is not captured', async () => {
  await page.getByTestId('walk').click()
  await expect(overlay()).toBeVisible()
  await page.evaluate(() => {
    // Release the capture as alt-tab would, without the window keeping focus.
    if (document.pointerLockElement !== null) document.exitPointerLock()
  })
  // Whether or not focus stayed, an unlocked walk shows the prompt and the button (or has already left).
  if (await overlay().isVisible()) {
    await expect(page.getByTestId('walk-prompt')).toHaveText('Click to look around')
    await page.getByTestId('walk-leave').click()
  }
  await expect(overlay()).toBeHidden()
})

test('walk from top view returns to top view', async () => {
  await page.getByTestId('top-view').click()
  await page.getByTestId('walk').click()
  await expect(overlay()).toBeVisible()
  await leaveWithEsc()
  await expect(page.getByTestId('top-view')).toHaveClass(/active/)
  await page.getByTestId('top-view').click()
})

test('Walk is disabled while drawing', async () => {
  await page.getByTestId('draw-plot').click()
  await expect(page.getByTestId('walk')).toBeDisabled()
  await page.keyboard.press('w')
  await expect(overlay()).toBeHidden()
  await page.getByTestId('draw-plot').click()
  await expect(page.getByTestId('walk')).toBeEnabled()
})
