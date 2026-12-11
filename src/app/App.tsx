/** Main application shell with a minimal route table and navigation. */
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { LibraryPage } from '@/features/library/pages/LibraryPage';
import { TunerPage } from '@/features/tuner/pages/TunerPage';
import { PracticePage } from '@/features/practice/pages/PracticePage';
import { SongViewerPage } from '@/features/player/pages/SongViewerPage';
import { SettingsFloatingMenu } from '@/features/settings/components/SettingsFloatingMenu';
import { SongEditPage } from '@/features/library/pages/SongEditPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="app-shell">
        <header className="topbar">
          <NavLink className="brand" to="/library">GuitarAPP</NavLink>
          <nav aria-label="Navegación principal">
            <NavLink to="/library">Biblioteca</NavLink>
            <NavLink to="/tuner">Afinador</NavLink>
            <NavLink to="/practice">Ensayo</NavLink>
          </nav>
        </header>
        <main>
          <Routes>
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/tuner" element={<TunerPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/song/:id" element={<SongViewerPage />} />
            <Route path="/edit-song/:id" element={<SongEditPage />} />
            <Route path="*" element={<Navigate to="/library" replace />} />
          </Routes>
        </main>
        <SettingsFloatingMenu />
      </div>
    </BrowserRouter>
  );
}
