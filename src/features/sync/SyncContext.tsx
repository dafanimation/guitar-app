import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient';
import { db } from '@/lib/db';
import { syncLibrary, SyncError } from '@/features/sync/syncService';

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'pending' | 'error';

interface SyncContextValue {
  status: SyncStatus;
  error: string | null;
  lastSyncedAt: number | null;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: PropsWithChildren) {
  const auth = useAuth();
  const [status, setStatus] = useState<SyncStatus>(navigator.onLine ? 'synced' : 'offline');
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const refreshPendingStatus = useCallback(async () => {
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }
    const pending = await db.songs
      .where('syncState')
      .anyOf(['dirty', 'deleted', 'pending', 'local'])
      .count();
    setStatus(pending > 0 ? 'pending' : 'synced');
  }, []);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine) {
      setStatus('offline');
      setError('Sin conexión. Los cambios seguirán guardados localmente.');
      return;
    }
    if (!isSupabaseConfigured) {
      setStatus('pending');
      setError('Supabase no está configurado.');
      return;
    }
    if (!auth.user) {
      setStatus('pending');
      setError('Inicia sesión para sincronizar.');
      return;
    }

    setStatus('syncing');
    setError(null);
    try {
      await syncLibrary(supabase, db);
      setLastSyncedAt(Date.now());
      await refreshPendingStatus();
    } catch (caught) {
      if (caught instanceof SyncError && caught.code === 'OFFLINE') setStatus('offline');
      else setStatus('error');
      setError(caught instanceof Error ? caught.message : 'No se pudo completar la sincronización.');
      await refreshPendingStatus().catch(() => undefined);
    }
  }, [auth.user, refreshPendingStatus]);

  useEffect(() => {
    const handleOnline = () => void refreshPendingStatus();
    const handleOffline = () => {
      setStatus('offline');
      setError('Sin conexión. Los cambios seguirán guardados localmente.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    void refreshPendingStatus();
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshPendingStatus]);

  const value = useMemo<SyncContextValue>(() => ({
    status,
    error,
    lastSyncedAt,
    syncNow,
  }), [status, error, lastSyncedAt, syncNow]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSync(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) throw new Error('useSync must be used within SyncProvider');
  return context;
}
