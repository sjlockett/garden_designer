import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, type ElectronApplication } from '@playwright/test'

const folders = new Map<ElectronApplication, string>()

/** Start the app with its own empty data folder, so tests never see or change your real gardens and safety copies. */
export async function launchApp(folder?: string): Promise<ElectronApplication> {
  const data = folder ?? (await mkdtemp(join(tmpdir(), 'garden-e2e-')))
  const app = await electron.launch({ args: ['.', `--user-data-dir=${data}`] })
  if (folder === undefined) folders.set(app, data)
  return app
}

/** Close the app without its question about unsaved changes, and remove its data folder if `launchApp` made it. */
export async function closeApp(app: ElectronApplication | undefined): Promise<void> {
  if (app === undefined) return
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy())).catch(() => {})
  await app.close().catch(() => {})
  const data = folders.get(app)
  if (data !== undefined) await rm(data, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})
}
