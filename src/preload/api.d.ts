import type { StudioFlowBridge } from '../shared/ipc'

declare global {
  interface Window {
    studioflow: StudioFlowBridge
  }
}

export {}
