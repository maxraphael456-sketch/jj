import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider'
import { WorkspaceProvider, useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { ToastProvider } from '@/components/ui/Toast'
import { AppShell } from '@/components/layout/AppShell'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { AccessPending, Splash, WorkspaceError } from '@/components/layout/Guards'
import { PageSkeleton } from '@/components/ui/Skeleton'
import LoginPage from '@/pages/Login'
import JoinPage from '@/pages/Join'
import ResetPasswordPage from '@/pages/ResetPassword'
import NotFoundPage from '@/pages/NotFound'

const HomePage = lazy(() => import('@/pages/Home'))
const MessagesPage = lazy(() => import('@/pages/Messages'))
const ProjectsPage = lazy(() => import('@/pages/Projects'))
const ProjectDetailPage = lazy(() => import('@/pages/ProjectDetail'))
const GitHubPage = lazy(() => import('@/pages/GitHub'))
const GithubCallbackPage = lazy(() => import('@/pages/GithubCallback'))
const StudioPage = lazy(() => import('@/pages/Studio'))
const FilesPage = lazy(() => import('@/pages/Files'))
const TasksPage = lazy(() => import('@/pages/Tasks'))
const CalendarPage = lazy(() => import('@/pages/Calendar'))
const SettingsPage = lazy(() => import('@/pages/Settings'))
const SetupPage = lazy(() => import('@/pages/Setup'))

function ScrollToTop() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])
  return null
}

function RequireAuth() {
  const { status } = useAuth()
  if (status === 'loading') return <Splash label="Restoring your session…" />
  if (status !== 'authenticated') return <Navigate to="/login" replace />
  return (
    <WorkspaceProvider>
      <Outlet />
    </WorkspaceProvider>
  )
}

function WorkspaceGate() {
  const { loading, error, accessDenied, setupRequired } = useWorkspace()
  if (loading) return <Splash />
  if (setupRequired) return <SetupPage />
  if (accessDenied) return <AccessPending />
  if (error) return <WorkspaceError message={error} />
  return <Outlet />
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <ScrollToTop />
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/join" element={<JoinPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<RequireAuth />}>
                <Route element={<WorkspaceGate />}>
                  <Route element={<AppShell />}>
                    <Route index element={<HomePage />} />
                    <Route path="messages" element={<MessagesPage />} />
                    <Route path="projects" element={<ProjectsPage />} />
                    <Route path="projects/:projectId" element={<ProjectDetailPage />} />
                    <Route path="github" element={<GitHubPage />} />
                    <Route path="github/callback" element={<GithubCallbackPage />} />
                    <Route path="studio" element={<StudioPage />} />
                    <Route path="files" element={<FilesPage />} />
                    <Route path="tasks" element={<TasksPage />} />
                    <Route path="calendar" element={<CalendarPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}
