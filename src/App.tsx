import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { PlannerProvider } from './context/PlannerContext'
import { SyncProvider } from './context/SyncContext'
import { configureDataSession } from './data/db'
import { AppShell } from './components/AppShell'
import { Logo } from './components/Logo'
import { Dashboard } from './views/Dashboard'

const AuthScreen = lazy(() =>
  import('./views/AuthScreen').then((module) => ({ default: module.AuthScreen })),
)
const Inbox = lazy(() =>
  import('./views/Inbox').then((module) => ({ default: module.Inbox })),
)
const Today = lazy(() =>
  import('./views/Today').then((module) => ({ default: module.Today })),
)
const Upcoming = lazy(() =>
  import('./views/Upcoming').then((module) => ({ default: module.Upcoming })),
)
const Calendar = lazy(() =>
  import('./views/Calendar').then((module) => ({ default: module.Calendar })),
)
const Projects = lazy(() =>
  import('./views/Projects').then((module) => ({ default: module.Projects })),
)
const ProjectDetail = lazy(() =>
  import('./views/ProjectDetail').then((module) => ({
    default: module.ProjectDetail,
  })),
)
const Completed = lazy(() =>
  import('./views/Completed').then((module) => ({ default: module.Completed })),
)
const Settings = lazy(() =>
  import('./views/Settings').then((module) => ({ default: module.Settings })),
)

function RouteFallback() {
  return (
    <div className="route-loading" role="status" aria-label="正在载入页面">
      <span className="route-loading-spinner" />
    </div>
  )
}

function SplashScreen() {
  return (
    <div className="splash-screen">
      <div className="splash-logo">
        <Logo size={36} />
      </div>
      <div className="splash-name">Tempo</div>
      <div className="splash-loader">
        <span />
      </div>
    </div>
  )
}

function NotFound() {
  return (
    <div className="page">
      <div className="page-not-found">
        <div className="not-found-code">404</div>
        <h1>这里没有安排</h1>
        <p>你访问的页面不存在，回到概览继续今天的节奏。</p>
        <Link to="/" className="button primary">
          返回概览
        </Link>
      </div>
    </div>
  )
}

function RoutedApp() {
  const location = useLocation()
  return (
    <Routes location={location}>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="today" element={<Today />} />
        <Route path="upcoming" element={<Upcoming />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:projectId" element={<ProjectDetail />} />
        <Route path="completed" element={<Completed />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

function AppContent() {
  const { cloudEnabled, user, loading } = useAuth()
  const [ready, setReady] = useState(false)
  const sessionKey = cloudEnabled ? (user ? `user_${user.id}` : null) : 'local'

  useEffect(() => {
    if (cloudEnabled && loading) return
    setReady(false)
    if (!cloudEnabled) {
      configureDataSession({ key: 'local', userId: 'local', cloud: false })
      setReady(true)
      return
    }
    if (user) {
      configureDataSession({ key: `user_${user.id}`, userId: user.id, cloud: true })
      setReady(true)
    }
  }, [cloudEnabled, user, loading])

  if (cloudEnabled && loading) return <SplashScreen />
  if (cloudEnabled && !user) {
    return (
      <Suspense fallback={<SplashScreen />}>
        <AuthScreen />
      </Suspense>
    )
  }
  if (!ready || !sessionKey) return <SplashScreen />

  return (
    <PlannerProvider key={sessionKey}>
      <SyncProvider>
        <Suspense fallback={<RouteFallback />}>
          <RoutedApp />
        </Suspense>
      </SyncProvider>
    </PlannerProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
