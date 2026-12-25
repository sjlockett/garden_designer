import { contextBridge, ipcRenderer } from 'electron'
import type { Command, GardenApi } from '../shared/api'

const api: GardenApi = {
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  startup: () => ipcRenderer.invoke('garden:startup'),
  open: (recent) => ipcRenderer.invoke('garden:open', recent),
  acceptOpened: () => ipcRenderer.invoke('garden:accept-opened'),
  newGarden: () => ipcRenderer.invoke('garden:new'),
  save: (text, as) => ipcRenderer.invoke('garden:save', text, as),
  autosave: (text) => ipcRenderer.invoke('garden:autosave', text),
  discardAutosave: () => ipcRenderer.invoke('garden:discard-autosave'),
  acceptRecovery: () => ipcRenderer.invoke('garden:accept-recovery'),
  close: (keepRecovery) => ipcRenderer.invoke('garden:close', keepRecovery),
  crashed: () => ipcRenderer.invoke('garden:crashed'),
  onCommand: (run) => {
    ipcRenderer.on('garden:command', (_, command: Command) => run(command))
  }
}

contextBridge.exposeInMainWorld('gardenApi', api)
