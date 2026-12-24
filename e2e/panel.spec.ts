import { expect, test } from '@playwright/test'
import { closeApp, launchApp } from './launch'

test('nothing in the side panel is cut off at its edge', async () => {
  const app = await launchApp()
  try {
    const page = await app.firstWindow()
    await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
    for (const tab of ['plot', 'ground', 'house', 'objects']) {
      await page.getByTestId(`tab-${tab}`).click()
      const hidden = await page.locator('.panel').evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(hidden, tab).toBe(0)
    }
    await expect(page.getByTestId('place-pergola')).toBeInViewport({ ratio: 1 })
  } finally {
    await closeApp(app)
  }
})
