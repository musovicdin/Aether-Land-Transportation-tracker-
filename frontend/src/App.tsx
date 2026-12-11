import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AcceptInvitePage } from './pages/accept-invite-page'
import { DashboardPage } from './pages/dashboard-page'
import { DriversPage } from './pages/drivers-page'
import { LocationsPage } from './pages/locations-page'
import { LoginPage } from './pages/login-page'
import { ReportsPage } from './pages/reports-page'
import { SettingsPage } from './pages/settings-page'
import { TrackingPage } from './pages/tracking-page'
import { TransportDetailPage } from './pages/transport-detail-page'
import { TransportsPage } from './pages/transports-page'
import { VehiclesPage } from './pages/vehicles-page'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="transports" element={<TransportsPage />} />
          <Route path="transports/:transportId" element={<TransportDetailPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="drivers" element={<DriversPage />} />
          <Route path="locations" element={<LocationsPage />} />
          <Route path="tracking" element={<TrackingPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
