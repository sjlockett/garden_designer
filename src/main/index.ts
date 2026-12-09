import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, screen, shell } from 'electron'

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

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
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

  placeOnSecondaryDisplay(win)
  win.once('ready-to-show', () => win.show())

  // Never navigate the app window away; open external links in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

ipcMain.handle('app:get-version', () => app.getVersion())

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
