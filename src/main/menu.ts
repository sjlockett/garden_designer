import { Menu, type MenuItemConstructorOptions } from 'electron'
import type { Command } from '../shared/api'
import { gardenName } from './gardenFiles'

/**
 * The app's menu. The shortcuts are only shown here (`registerAccelerator: false`): the renderer handles the keys,
 * so that it can finish a half-typed field first. There is no Reload, which would throw the garden away.
 */
export function buildMenu(recent: readonly string[], send: (c: Command) => void, showCopies: () => void, quit: () => void, dev: boolean): Menu {
  const item = (label: string, accelerator: string, command: Command): MenuItemConstructorOptions => ({
    label,
    accelerator,
    registerAccelerator: false,
    click: () => send(command)
  })
  const recentItems: MenuItemConstructorOptions[] = recent.map((path, i) => ({
    label: gardenName(path).replaceAll('&', '&&'),
    sublabel: path,
    toolTip: path,
    click: () => send({ type: 'open-recent', recent: i })
  }))
  return Menu.buildFromTemplate([
    {
      label: '&File',
      submenu: [
        item('&New', 'CmdOrCtrl+N', { type: 'new' }),
        item('&Open…', 'CmdOrCtrl+O', { type: 'open' }),
        { label: 'Open &Recent', enabled: recentItems.length > 0, submenu: recentItems },
        { type: 'separator' },
        item('&Save', 'CmdOrCtrl+S', { type: 'save' }),
        item('Save &As…', 'CmdOrCtrl+Shift+S', { type: 'save-as' }),
        { type: 'separator' },
        { label: 'Show Safety &Copies', click: showCopies },
        { type: 'separator' },
        { label: 'E&xit', click: quit }
      ]
    },
    {
      label: '&View',
      submenu: [{ role: 'togglefullscreen' }, ...(dev ? [{ role: 'toggleDevTools' } as const] : [])]
    },
    { label: '&Help', submenu: [item('&Keyboard Shortcuts', 'F1', { type: 'shortcuts' })] }
  ])
}
