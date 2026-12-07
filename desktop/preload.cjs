const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('tempoDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
  httpRequest: (options) => ipcRenderer.invoke('tempo:http-request', options),
  setZoomFactor: (factor) => ipcRenderer.invoke('tempo:set-zoom-factor', factor),
})
