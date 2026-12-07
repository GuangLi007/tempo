const {
  app,
  BrowserWindow,
  Menu,
  shell,
  nativeTheme,
  protocol,
  net,
  ipcMain,
} = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const APP_ID = 'com.tempo.planner'
const APP_SCHEME = 'tempo'
const isDev = !app.isPackaged
let mainWindow = null

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

app.setAppUserModelId(APP_ID)
app.setName('Tempo')

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: '#0c0d10',
    show: false,
    title: 'Tempo',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })

  Menu.setApplicationMenu(null)
  nativeTheme.themeSource = 'dark'
  mainWindow.webContents.setZoomFactor(1.1)

  void mainWindow.loadURL(`${APP_SCHEME}://app/index.html`)

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://`)) {
      event.preventDefault()
      if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    }
  })

  if (isDev) {
    mainWindow.webContents.on('before-input-event', (_event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        mainWindow.webContents.toggleDevTools()
      }
    })
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

const ALLOWED_HTTP_METHODS = new Set([
  'GET',
  'PUT',
  'POST',
  'PROPFIND',
  'MKCOL',
  'DELETE',
  'HEAD',
])

ipcMain.handle('tempo:set-zoom-factor', (event, factor) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  const numeric = Number(factor)
  const clamped = Number.isFinite(numeric)
    ? Math.min(1.4, Math.max(0.85, numeric))
    : 1.1
  window?.webContents.setZoomFactor(clamped)
  return clamped
})

ipcMain.handle('tempo:http-request', async (_event, options = {}) => {
  const rawUrl = String(options.url ?? '')
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error('无效的网络地址')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('仅支持 HTTP/HTTPS 网络请求')
  }
  const method = String(options.method ?? 'GET').toUpperCase()
  if (!ALLOWED_HTTP_METHODS.has(method)) {
    throw new Error(`不支持的请求方法：${method}`)
  }

  const headers = {}
  if (options.headers && typeof options.headers === 'object') {
    for (const [key, value] of Object.entries(options.headers)) {
      if (typeof value === 'string' || typeof value === 'number') {
        headers[String(key)] = String(value)
      }
    }
  }
  if (!Object.keys(headers).some((key) => key.toLowerCase() === 'user-agent')) {
    headers['User-Agent'] = `Tempo/${app.getVersion()} (Electron)`
  }

  const timeout = Math.min(Number(options.timeoutMs) || 60000, 120000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(parsed.toString(), {
      method,
      headers,
      body: ['GET', 'HEAD'].includes(method) ? undefined : options.body,
      redirect: 'follow',
      signal: controller.signal,
    })
    const text = await response.text()
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      text,
    }
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new Error('请求超时，请检查网络后重试')
    }
    throw new Error(error instanceof Error ? error.message : '网络请求失败')
  } finally {
    clearTimeout(timer)
  }
})

app.whenReady().then(() => {
  const webRoot = path.join(__dirname, '..', 'dist-native')

  protocol.handle(APP_SCHEME, (request) => {
    try {
      const requestUrl = new URL(request.url)
      let pathname = decodeURIComponent(requestUrl.pathname)
      if (!pathname || pathname === '/') pathname = '/index.html'
      const filePath = path.normalize(path.join(webRoot, pathname))
      if (filePath !== webRoot && !filePath.startsWith(webRoot + path.sep)) {
        return new Response('Forbidden', { status: 403 })
      }
      return net.fetch(pathToFileURL(filePath).toString())
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
