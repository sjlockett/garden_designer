import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { closeApp, launchApp } from './launch'

test('moving the light moves the shadows, is remembered, and is no change to the garden', async () => {
  const data = await mkdtemp(join(tmpdir(), 'garden-light-'))
  let app = await launchApp(data)
  try {
    let page = await app.firstWindow()
    const view = page.locator('[data-testid="viewport"] canvas')
    await expect(view).toBeVisible()
    await page.keyboard.press('t')
    await page.waitForTimeout(800)
    const before = await view.screenshot()
    await page.getByTestId('light-direction').fill('0')
    await page.getByTestId('light-height').fill('25')
    await page.waitForTimeout(500)
    expect((await view.screenshot()).equals(before)).toBe(false)
    await expect(page).toHaveTitle('Untitled garden – Garden Designer')

    // Close normally, so that the setting is written out.
    const closed = new Promise<void>((done) => app.once('close', () => done()))
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await closed
    app = await launchApp(data)
    page = await app.firstWindow()
    await expect(page.getByTestId('light-direction')).toHaveValue('0')
    await expect(page.getByTestId('light-height')).toHaveValue('25')
  } finally {
    await closeApp(app)
    await rm(data, { recursive: true, force: true, maxRetries: 5 })
  }
})
