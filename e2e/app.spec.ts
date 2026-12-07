import { _electron as electron, expect, test } from '@playwright/test'

test('app window opens with a 3D scene', async () => {
  const app = await electron.launch({ args: ['.'] })
  try {
    const page = await app.firstWindow()
    await expect(page).toHaveTitle('Garden Designer')
    await expect(page.getByText('Garden Designer', { exact: true })).toBeVisible()

    // The app version comes from the main process via the preload bridge.
    await expect(page.locator('.version')).toHaveText(/^v\d+\.\d+\.\d+$/)

    // R3F renders into a WebGL canvas inside the viewport.
    const canvas = page.locator('[data-testid="viewport"] canvas')
    await expect(canvas).toBeVisible()
    const hasWebGl = await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement
      return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'))
    })
    expect(hasWebGl).toBe(true)

    // Renderer must not have Node.js access.
    expect(await page.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe('undefined')

    await page.waitForTimeout(1000)
    await page.screenshot({ path: 'test-results/m0-scene.png' })
  } finally {
    await app.close()
  }
})
