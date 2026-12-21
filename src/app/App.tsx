/* Descripcion: Componente principal de la aplicación con una tabla de rutas mínima y navegación.
 * Version: 1.0. 
 * Ubicacion: src/app/App.tsx
 * 
 * Mejoras:  */
/** Main application shell with a minimal route table and navigation. */
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
/* import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'; */
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext';
import { SyncStatus } from '@/features/sync/components/SyncStatus';
import { useSync } from '@/features/sync/SyncContext';
import { useSettings } from '@/features/settings/SettingsContext';
import { useInterfaceMode } from '@/features/settings/useInterfaceMode';
import { IconButton } from '@/components/IconButton';

const LibraryPage = lazy(() => import('@/features/library/pages/LibraryPage').then((module) => ({ default: module.LibraryPage })));
const TunerPage = lazy(() => import('@/features/tuner/pages/TunerPage').then((module) => ({ default: module.TunerPage })));
const PracticePage = lazy(() => import('@/features/practice/pages/PracticePage').then((module) => ({ default: module.PracticePage })));
const SongViewerPage = lazy(() => import('@/features/player/pages/SongViewerPage').then((module) => ({ default: module.SongViewerPage })));
const SettingsFloatingMenu = lazy(() => import('@/features/settings/components/SettingsFloatingMenu').then((module) => ({ default: module.SettingsFloatingMenu })));
const SongEditPage = lazy(() => import('@/features/library/pages/SongEditPage').then((module) => ({ default: module.SongEditPage })));
const AuthPage = lazy(() => import('@/features/auth/pages/AuthPage').then((module) => ({ default: module.AuthPage })));
const ResetPasswordPage = lazy(() => import('@/features/auth/pages/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })));


function ProtectedRoute({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.loading) return <section className="viewer-state"><p>Cargando sesión…</p></section>;
  if (auth.configured && !auth.user) {
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }
  return children;
}

export function App() {
  const auth = useAuth();
  const sync = useSync();
  const { interfaceMode, setInterfaceMode } = useSettings();
  const isMobileLayout = useInterfaceMode();
  const userId = auth.user?.id;
  const syncNow = sync.syncNow;

  useEffect(() => {
    if (!userId) return;

    void syncNow();
    const handleFocus = () => void syncNow();
    const intervalId = window.setInterval(() => void syncNow(), 5 * 60 * 1000);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [syncNow, userId]);

  return (
    <HashRouter>
      <div className="app-shell">
        <header className="topbar">
          <NavLink className="brand" to="/library">GuitarAPP</NavLink>
          <nav aria-label="Navegación principal">
            <NavLink to="/library">Biblioteca</NavLink>
            <NavLink to="/tuner">Afinador</NavLink>
            <NavLink to="/practice">Ensayo</NavLink>
          </nav>
          <SyncStatus />
          <IconButton
            icon={isMobileLayout ? '▣' : '▭'}
            tooltip={`Cambiar a modo ${isMobileLayout ? 'PC' : 'Móvil'}`}
            onClick={() => setInterfaceMode(isMobileLayout ? 'pc' : 'mobile')}
            className="interface-mode-toggle"
            pressed={interfaceMode !== 'auto'}
            variant={interfaceMode !== 'auto' ? 'active' : 'default'}
          />
          {auth.configured && (
            <div className="auth-account">
              {auth.user ? (
                <>
                  <span title={auth.user.email}>{auth.user.email}</span>
                  <button type="button" onClick={() => void auth.signOut().catch((error: unknown) => console.error(error))}>Salir</button>
                </>
              ) : (
                <NavLink className="auth-login-link" to="/auth">Iniciar sesión</NavLink>
              )}
            </div>
          )}
        </header>
        <main>
          <Suspense fallback={<section className="viewer-state"><p>Cargando…</p></section>}>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/auth/reset" element={<ResetPasswordPage />} />
              <Route path="/library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
              <Route path="/tuner" element={<ProtectedRoute><TunerPage /></ProtectedRoute>} />
              <Route path="/practice" element={<ProtectedRoute><PracticePage /></ProtectedRoute>} />
              <Route path="/song/:id" element={<ProtectedRoute><SongViewerPage /></ProtectedRoute>} />
              <Route path="/song/:id/edit" element={<ProtectedRoute><SongEditPage /></ProtectedRoute>} />
              <Route path="/edit-song/:id" element={<ProtectedRoute><SongEditPage /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/library" replace />} />
            </Routes>
          </Suspense>
        </main>
        <Suspense fallback={null}>
          <SettingsFloatingMenu />
        </Suspense>
      </div>
    </HashRouter>
  );
}
