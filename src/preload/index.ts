import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS, IPC_EVENTS, type StudioFlowBridge } from '@shared/ipc'

const allowedChannels = new Set<string>(IPC_CHANNELS)
const allowedEvents = new Set<string>(IPC_EVENTS)

const bridge: StudioFlowBridge = {
  invoke: (channel, ...input) => {
    if (!allowedChannels.has(channel)) return Promise.reject(new Error(`Appel non autorisé : ${channel}`))
    return ipcRenderer.invoke(channel, input[0])
  },
  on: (event, listener) => {
    if (!allowedEvents.has(event)) throw new Error(`Événement non autorisé : ${event}`)
    const wrapped = (_e: IpcRendererEvent, payload: unknown) => listener(payload as never)
    ipcRenderer.on(event, wrapped)
    return () => ipcRenderer.removeListener(event, wrapped)
  }
}

contextBridge.exposeInMainWorld('studioflow', bridge)
