import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { app, BrowserWindow, dialog, ipcMain, Menu, screen, shell } from 'electron'
import type { Command, OpenResult, SaveResult } from '../shared/api'
import { GardenFiles } from './gardenFiles'
import { buildMenu } from './menu'

const FILTERS = [{ name: 'Garden', extensions: ['garden'] }]

let win: BrowserWindow | null = null
/** Whether the renderer can answer a close request (asking about unsaved changes). */
let canAsk = false
const files = new GardenFiles(app.getPath('userData'), refreshMenu)

function send(command: Command): void {
  win?.webContents.send('garden:command', command)
}

function refreshMenu(): void {
  const showCopies = async (): Promise<void> => {
    await mkdir(files.copiesFolder, { recursive: true })
    await shell.openPath(files.copiesFolder)
  }
  Menu.setApplicationMenu(buildMenu(files.recent, send, () => void showCopies(), () => win?.close(), !app.isPackaged))
}

/**
 * GARDEN_DISPLAY=secondary opens the window centred on a screen other than the main one (for test runs
 * and try-outs that shouldn't take over the main screen). Without it, or with only one screen, the
 * window opens where Electron puts it.
 */
function placeOnSecondaryDisplay(win: BrowserWindow): void {
  if (process.env['GARDEN_DISPLAY'] !== 'secondary') return
  const primary = screen.getPrimaryDisplay()
  const other = screen.getAllDisplays().find((d) => d.id !== primary.id)
  if (other === undefined) return
  const area = other.workArea
  const width = Math.min(1400, area.width)
  const height = Math.min(900, area.height)
  win.setBounds({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height
  })
}

function createWindow(): void {
  const created = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Garden Designer',
    backgroundColor: '#cfe3f0',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  placeOnSecondaryDisplay(created)
  win = created
  canAsk = false
  created.once('ready-to-show', () => created.show())

  // The renderer asks about unsaved changes, then closes the window itself. If it can't answer, just close:
  // the safety copy is offered at the next start.
  created.on('close', (event) => {
    if (!canAsk) return
    event.preventDefault()
    send({ type: 'close' })
  })
  created.on('closed', () => (win = null))
  created.on('unresponsive', () => (canAsk = false))
  created.on('responsive', () => (canAsk = true))
  created.webContents.on('render-process-gone', () => (canAsk = false))

  // Never navigate the app window away; open external links in the default browser.
  created.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  created.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void created.loadURL(devUrl)
  } else {
    void created.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

ipcMain.handle('app:get-version', () => app.getVersion())

ipcMain.handle('garden:startup', () => {
  canAsk = true
  return files.startup()
})

ipcMain.handle('garden:open', async (_, recent?: unknown): Promise<OpenResult> => {
  if (win === null) return { ok: false, cancelled: true }
  if (typeof recent === 'number') {
    const path = files.recent[recent]
    return path === undefined ? { ok: false, cancelled: true } : files.read(path)
  }
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Open garden', filters: FILTERS, properties: ['openFile'] })
  return canceled || filePaths[0] === undefined ? { ok: false, cancelled: true } : files.read(filePaths[0])
})

ipcMain.handle('garden:save', async (_, text: unknown, as: unknown): Promise<SaveResult> => {
  if (win === null || typeof text !== 'string') return { ok: false, cancelled: true }
  if (files.current !== null && as !== true) return files.save(files.current, text)
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save garden',
    defaultPath: files.current ?? join(app.getPath('documents'), 'My garden.garden'),
    filters: FILTERS
  })
  if (canceled || !filePath) return { ok: false, cancelled: true }
  if (/\.garden$/i.test(filePath)) return files.save(filePath, text)
  // The dialog only asked about replacing the name as typed.
  const path = `${filePath}.garden`
  if (existsSync(path)) return { ok: false, cancelled: false, name: path, error: 'A garden with that name already exists there.' }
  return files.save(path, text)
})

ipcMain.handle('garden:accept-opened', () => files.accept())
ipcMain.handle('garden:new', () => files.newGarden())
ipcMain.handle('garden:autosave', (_, text: unknown) => (typeof text === 'string' ? files.autosave(text) : false))
ipcMain.handle('garden:discard-autosave', () => files.discardAutosave())
ipcMain.handle('garden:accept-recovery', () => files.acceptRecovery())
ipcMain.handle('garden:crashed', () => {
  canAsk = false
})
ipcMain.handle('garden:close', async (_, keepRecovery: unknown) => {
  if (keepRecovery !== true) await files.discardAutosave()
  await files.settled()
  win?.destroy()
})

// Two copies running at once would fight over the safety copies: bring the first to the front instead.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win === null) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  void app.whenReady().then(() => {
    refreshMenu()
    createWindow()
    app.on('activate', () => {
      if (win === null) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
