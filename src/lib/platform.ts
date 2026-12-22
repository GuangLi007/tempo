interface CapacitorBridge {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  registerPlugin?: (name: string) => unknown
}

interface DesktopHttpRequest {
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
}

interface DesktopHttpResponse {
  status: number
  headers: Record<string, string>
  text: string
}

interface TempoDesktopBridge {
  isDesktop: true
  platform: string
  versions: { electron: string; chrome: string }
  httpRequest: (options: DesktopHttpRequest) => Promise<DesktopHttpResponse>
  setZoomFactor: (factor: number) => Promise<number>
}

declare global {
  interface Window {
    Capacitor?: CapacitorBridge
    tempoDesktop?: TempoDesktopBridge
  }
}

const buildTarget = import.meta.env.VITE_NATIVE === '1'
const capacitorNative =
  typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() === true
const fileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:'

export const isNativeShell = buildTarget || capacitorNative || fileProtocol
export const isElectronShell =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'file:' || /Electron/i.test(navigator.userAgent))
export const isAndroidShell = isNativeShell && !isElectronShell
