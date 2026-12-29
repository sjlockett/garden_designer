import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeApp, launchApp } from './launch'

declare global {
  interface Window {
    __gardenTest?: { toScreen(x: number, y: number, z: number): { x: number; y: number }; store: { getState(): any } }
  }
}

let root: string
let app: ElectronApplication
let page: Page

/** Start the app on this test's data folder, as if starting it again. */
async function start() {
  app = await launchApp(join(root, 'data'))
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="viewport"] canvas')).toBeVisible()
  await page.waitForFunction(() => window.__gardenTest !== undefined)
}
test.beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'garden-files-'))
  await start()
})
test.afterEach(async () => {
  await closeApp(app)
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
})

/** Answer the system's file dialogs with this file. */
const choose = (name: string) =>
  app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, join(root, name))
const ground = () => page.evaluate(() => window.__gardenTest!.store.getState().groundType)
const setGround = (type: 'gravel' | 'soil' | 'paving') => page.evaluate((t) => window.__gardenTest!.store.getState().setGroundType(t), type)
/** Press the window's close button. */
const pressClose = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
const ended = () => new Promise<void>((done) => app.once('close', () => done()))
const dialog = () => page.getByTestId('project-dialog')

test('save a garden, close, and carry on where you left off', async () => {
  await setGround('gravel')
  await expect(page).toHaveTitle('● Untitled garden – Garden Designer')
  // Without ".garden": it is added.
  await choose('Back garden')
  await page.keyboard.press('Control+s')
  await expect(page).toHaveTitle('Back garden – Garden Designer')
  expect(JSON.parse(await readFile(join(root, 'Back garden.garden'), 'utf8'))).toMatchObject({ version: 2, design: { groundType: 'gravel' } })

  const closed = ended()
  await pressClose()
  await closed
  await start()
  await expect(page).toHaveTitle('Back garden – Garden Designer')
  expect(await ground()).toBe('gravel')
  const recent = await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.items[0].submenu!.items[2].submenu!.items.map((i) => i.label))
  expect(recent).toEqual(['Back garden'])
})

test('closing with unsaved changes asks first, after finishing a half-typed field', async () => {
  await page.getByTestId('edge-input-0').fill('12 m')
  await pressClose()
  await expect(dialog()).toContainText('Save the changes to “Untitled garden”?')
  await expect(page.getByTestId('answer-yes')).toBeFocused()
  // Shortcuts wait for the answer.
  await page.keyboard.press('t')
  expect(await page.evaluate(() => window.__gardenTest!.store.getState().view)).toBe('orbit')
  await page.keyboard.press('Escape')
  await expect(dialog()).toHaveCount(0)
  await expect(page.getByTestId('edge-input-0')).toHaveValue('12.00 m')

  await pressClose()
  const closed = ended()
  // The app may be gone before the click reports back; `closed` is the check that it worked.
  await page.getByTestId('answer-no').click().catch(() => {})
  await closed
  await start()
  await expect(page).toHaveTitle('Untitled garden – Garden Designer')
  await expect(dialog()).toHaveCount(0)
})

test('after a crash, unsaved work can be restored and saved', async () => {
  await choose('Back.garden')
  await page.getByTestId('save').click()
  await expect(page).toHaveTitle('Back – Garden Designer')
  await setGround('soil')
  await expect.poll(async () => (await readdir(join(root, 'data', 'autosave')).catch(() => [])).length, { timeout: 15_000 }).toBe(1)
  const closed = ended()
  // Kill Electron's own main process: on Windows `app.process()` is the cmd.exe that started it, and
  // killing that leaves the app running (the restart then just brings the old window forward).
  const pid = await app.evaluate(() => process.pid)
  process.kill(pid, 'SIGKILL')
  await closed

  await start()
  await expect(dialog()).toContainText('closed before your changes to “Back” were saved')
  expect(await ground()).toBe('lawn')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialog()).toBeVisible()
  await page.getByTestId('answer-yes').click()
  await expect(page).toHaveTitle('● Back – Garden Designer')
  expect(await ground()).toBe('soil')
  await page.keyboard.press('Control+s')
  await expect(page).toHaveTitle('Back – Garden Designer')
  expect(await readFile(join(root, 'Back.garden'), 'utf8')).toContain('"groundType":"soil"')
})

test('a damaged file is refused and the garden stays', async () => {
  await setGround('paving')
  await choose('Back.garden')
  await page.getByTestId('save').click()
  await writeFile(join(root, 'Bad.garden'), '{"format":"garden-designer","version":1,"design":{"bou')
  await choose('Bad.garden')
  await page.getByTestId('open').click()
  await expect(dialog()).toContainText('“Bad” can’t be opened')
  await page.getByTestId('answer-cancel').click()
  await expect(page).toHaveTitle('Back – Garden Designer')
  expect(await ground()).toBe('paving')
})

test('F1 lists the shortcuts, and the menu has no Reload', async () => {
  await page.keyboard.press('F1')
  await expect(dialog()).toContainText('Ctrl+Shift+S')
  await page.keyboard.press('Escape')
  await expect(dialog()).toHaveCount(0)
  const labels = await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.items.flatMap((m) => m.submenu!.items.map((i) => i.label)))
  expect(labels).toContain('Show Safety &Copies')
  expect(labels.join()).not.toMatch(/reload/i)
})

test('resizing the window keeps the garden in view from above', async () => {
  await page.keyboard.press('t')
  const width = () =>
    page.evaluate(() => {
      const t = window.__gardenTest!
      const canvas = document.querySelector('[data-testid="viewport"] canvas')!.getBoundingClientRect()
      return (t.toScreen(5, 0, 0).x - t.toScreen(-5, 0, 0).x) / Math.min(canvas.height / 8, canvas.width / 10)
    })
  await expect.poll(width).toBeGreaterThan(5)
  const before = await width()
  const height = await page.evaluate(() => innerHeight)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(950, 620))
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect.poll(() => page.evaluate(() => innerHeight)).toBeLessThan(height)
  await expect.poll(width).toBeCloseTo(before, 1)
})

test('"Apply rectangle" asks before replacing a drawn plot', async () => {
  await page.evaluate(() => {
    const s = window.__gardenTest!.store.getState()
    s.loadDesign({ ...s, boundary: [{ x: -5, z: -4 }, { x: 5, z: -4 }, { x: 5, z: 4 }, { x: 0, z: 6 }, { x: -5, z: 4 }] })
  })
  await page.getByTestId('rect-apply').click()
  await expect(page.getByTestId('boundary-dialog')).toContainText('This replaces the shape of your plot. Continue?')
  await page.getByTestId('confirm-boundary').click()
  await expect(page.getByTestId('plot-area')).toHaveText('80.00 m²')
})
