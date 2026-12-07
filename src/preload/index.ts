import { contextBridge, ipcRenderer } from 'electron'
import type { GardenApi } from '../shared/api'

const api: GardenApi = {
  getVersion: () => ipcRenderer.invoke('app:get-version')
}

contextBridge.exposeInMainWorld('gardenApi', api)
