import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './styles/global.css'
import App from './App'
import { isAndroidShell, isNativeShell } from './lib/platform'
import { generateTestData } from './generateTestData'

// Demo data is a development aid only. Never seed a real install, and keep it
// opt-in so a fresh local database stays empty unless explicitly requested.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('seed')) {
  void generateTestData()
}

async function prepareNativeRuntime() {
  if (!isNativeShell) {
    const { registerSW } = await import('virtual:pwa-register')
    registerSW({ immediate: true })
    return
  }

  document.documentElement.dataset.native = 'true'

  if (isAndroidShell) {
    try {
      const [{ StatusBar, Style }, { SplashScreen }] = await Promise.all([
        import('@capacitor/status-bar'),
        import('@capacitor/splash-screen'),
      ])
      await StatusBar.setOverlaysWebView({ overlay: false })
      await StatusBar.setStyle({ style: Style.Dark })
      await StatusBar.setBackgroundColor({ color: '#0d0e11' })
      await SplashScreen.hide()
    } catch {
      // The web UI remains usable if a native shell plugin is unavailable.
    }
  }

  // Bundled native apps load their assets from the package. A stale service
  // worker from an older PWA install must never shadow a newer APK or EXE.
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((registration) => registration.unregister()))
    }
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
    }
  } catch {
    // Cleanup is best-effort; the app remains fully usable without it.
  }
}

void prepareNativeRuntime()

const Router = isNativeShell ? HashRouter : BrowserRouter

ReactDOM.createRoot(document.getElementById('root')!).render(
  <Router>
    <App />
  </Router>,
)

