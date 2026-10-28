import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from './LoadingState'
import { useAuth } from '@/contexts/AuthContext'

export function ProtectedRoute({ admin = false }: { admin?: boolean }) {
  const { isAuthenticated, isAdmin, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingState label="Validando seu acesso..." />
  if (!isAuthenticated) return <Navigate to="/entrar" state={{ from: location.pathname }} replace />
  if (admin && !isAdmin) return <Navigate to="/minha-conta" replace />
  return <Outlet />
}
