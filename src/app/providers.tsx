/** React providers for Supabase and the local Dexie database context. */
import { createContext, type PropsWithChildren, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import { db, type GuitarDatabase } from '@/lib/db';
import { SettingsProvider } from '@/features/settings/SettingsContext';
import { AuthProvider } from '@/features/auth/AuthContext';
import { SyncProvider } from '@/features/sync/SyncContext';

interface AppContextValue {
  supabase: SupabaseClient;
  db: GuitarDatabase;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <AuthProvider>
      <SyncProvider>
        <SettingsProvider>
          <AppContext.Provider value={{ supabase, db }}>{children}</AppContext.Provider>
        </SettingsProvider>
      </SyncProvider>
    </AuthProvider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppContext(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProviders');
  return context;
}
