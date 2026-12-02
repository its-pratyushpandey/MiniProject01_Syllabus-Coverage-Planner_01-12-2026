import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useOutletContext } from 'react-router-dom'
import { AuthProvider } from './lib/AuthContext'
import { useAuth } from './lib/auth'
import { LoadingState } from './components/UI'
import type { WorkspaceContext } from './components/AppLayout'
import './App.css'
import './responsive-overrides.css'

const Landing = lazy(() => import('./pages/Landing').then((module) => ({ default: module.Landing })))
const AuthPage = lazy(() => import('./pages/Auth').then((module) => ({ default: module.AuthPage })))
const AppLayout = lazy(() => import('./components/AppLayout').then((module) => ({ default: module.AppLayout })))
const ProfileSettings = lazy(() => import('./components/AppLayout').then((module) => ({ default: module.ProfileSettings })))
const Dashboard = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })))
const Syllabi = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Syllabi })))
const Workspace = lazy(() => import('./pages/Workspace').then((module) => ({ default: module.Workspace })))
const ToolPage = lazy(() => import('./pages/Tools').then((module) => ({ default: module.ToolPage })))
const Admin = lazy(() => import('./pages/Admin').then((module) => ({ default: module.Admin })))
const Unauthorized = lazy(() => import('./pages/Unauthorized').then((module) => ({ default: module.Unauthorized })))

function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingState />
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

function StudentOnly() {
  const { user } = useAuth()
  const context = useOutletContext<WorkspaceContext>()
  return user?.role === 'admin' ? <Navigate to="/unauthorized" replace /> : <Outlet context={context} />
}

function AdminOnly() {
  const { user } = useAuth()
  return user?.role === 'admin' ? <Outlet /> : <Navigate to="/unauthorized" replace />
}

export default function App() {
  return <BrowserRouter><AuthProvider><Suspense fallback={<LoadingState />}><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route element={<Protected />}>
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="/app" element={<AppLayout />}>
      <Route element={<StudentOnly />}>
        <Route index element={<Dashboard />} />
        <Route path="syllabi" element={<Syllabi />} />
        <Route path="syllabi/:id" element={<Workspace />} />
        <Route path="tutor" element={<ToolPage tool="tutor" />} />
        <Route path="planner" element={<ToolPage tool="planner" />} />
        <Route path="exams" element={<ToolPage tool="exams" />} />
        <Route path="viva" element={<ToolPage tool="viva" />} />
        <Route path="analytics" element={<ToolPage tool="analytics" />} />
        <Route path="rescue" element={<ToolPage tool="rescue" />} />
        <Route path="predictions" element={<Navigate to="/app/analytics" replace />} />
      </Route>
      <Route element={<AdminOnly />}>
        <Route path="admin" element={<Admin />} />
      </Route>
      <Route path="profile" element={<ProfileSettings />} />
    </Route></Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense></AuthProvider></BrowserRouter>
}
