import { Navigate, Route, Routes } from 'react-router'

import { useAuth } from './hooks/useAuth'
import { LoginPage } from './pages/login-page'
import { WorkPage } from './pages/work-page'

export default function App() {
  const { session, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <p className="text-sm text-fg-muted">Loading…</p>
      </div>
    )
  }

  return (
    <Routes>
      {session ? (
        <>
          <Route path="/" element={<WorkPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      ) : (
        <>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </>
      )}
    </Routes>
  )
}
