import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

const exe = join(process.cwd(), 'release', 'win-unpacked', 'Garden Designer.exe')

// Opt-in (PACKAGED=1) and only after `npm run dist`. On PCs with Windows Smart App Control
// switched on, the unsigned packaged exe is blocked from starting, so this test cannot run there.
test.skip(process.env['PACKAGED'] !== '1' || !existsSync(exe), 'set PACKAGED=1 after npm run dist')

test('packaged app starts and renders the scene', async () => {
  const app = await electron.launch({ executablePath: exe })
  try {
    const page = await app.firstWindow()
    await expect(page.locator('.version')).toHaveText('v0.1.0')
    await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  } finally {
    await app.close()
  }
})
