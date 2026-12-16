// ============================================================================
// GuitarAPP · Listas de ensayo (setlists) + refresh de canciones
// Ubicación: src/features/practice/hooks/usePracticeSetlists.ts
// v1.1.0
// Cambios:
//   · Expone `refreshSongs()` para que la PracticePage pueda recargar la
//     lista tras guardar cambios (p. ej. BPM) que no se reflejan en el
//     estado local hasta que se recarga.
// ============================================================================
import { useCallback, useEffect, useState } from 'react';
import type { Song } from '@/types/song';
import { db } from '@/lib/db';

export interface PracticeSetlist {
  id: string;
  name: string;
  songIds: string[];
  createdAt: number;
}

const STORAGE_KEY = 'guitarapp-practice-setlists-v1';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `setlist-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface UsePracticeSetlistsResult {
  setlists: PracticeSetlist[];
  songs: Song[];
  refreshSongs: () => Promise<void>;
  createSetlist: (name: string, songIds: string[]) => string;
  updateSetlist: (id: string, name: string, songIds: string[]) => void;
  deleteSetlist: (id: string) => void;
}

export function usePracticeSetlists(): UsePracticeSetlistsResult {
  const [setlists, setSetlists] = useState<PracticeSetlist[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) setSetlists(parsed);
    } catch { /* ignore */ }
  }, []);

  const refreshSongs = useCallback(async () => {
    try {
      const list = await db.songs.toArray();
      setSongs([...list].sort((a, b) => a.title.localeCompare(b.title)));
    } catch (err) {
      console.error('No se pudieron cargar canciones', err);
    }
  }, []);

  useEffect(() => {
    void refreshSongs();
  }, [refreshSongs]);

  const persist = useCallback((next: PracticeSetlist[]) => {
    setSetlists(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, []);

  const createSetlist = useCallback((name: string, songIds: string[]) => {
    const id = generateId();
    persist([
      ...setlists,
      { id, name: name.trim() || 'Lista sin nombre', songIds, createdAt: Date.now() },
    ]);
    return id;
  }, [setlists, persist]);

  const updateSetlist = useCallback((id: string, name: string, songIds: string[]) => {
    persist(setlists.map((s) => s.id === id
      ? { ...s, name: name.trim() || 'Lista sin nombre', songIds }
      : s));
  }, [setlists, persist]);

  const deleteSetlist = useCallback((id: string) => {
    persist(setlists.filter((s) => s.id !== id));
  }, [setlists, persist]);

  return { setlists, songs, refreshSongs, createSetlist, updateSetlist, deleteSetlist };
}