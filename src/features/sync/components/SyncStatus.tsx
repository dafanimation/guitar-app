import { useSync, type SyncStatus as SyncStatusValue } from '@/features/sync/SyncContext';
import { useAuth } from '@/features/auth/AuthContext';
import { IconButton } from '@/components/IconButton';

function iconFor(status: SyncStatusValue): string {
  if (status === 'syncing') return '☁↻';
  if (status === 'offline') return '☁×';
  if (status === 'pending' || status === 'error') return '☁!';
  return '☁✓';
}

function labelFor(status: SyncStatusValue): string {
  if (status === 'syncing') return 'Sincronizando...';
  if (status === 'offline') return 'Sin conexión';
  if (status === 'pending') return 'Cambios pendientes';
  if (status === 'error') return 'Error de sincronización';
  return 'Sincronizado';
}

export function SyncStatus() {
  const auth = useAuth();
  const sync = useSync();

  if (!auth.user) return null;

  return (
    <div className="sync-status" title={sync.error ?? undefined}>
      <span className={`sync-icon sync-icon-${sync.status}`} aria-hidden="true">{iconFor(sync.status)}</span>
      <span className="sync-label">{labelFor(sync.status)}</span>
      <IconButton
        icon="↻"
        tooltip={sync.error ?? 'Sincronizar ahora'}
        onClick={() => void sync.syncNow()}
        disabled={sync.status === 'syncing'}
        className="sync-button"
      />
      {sync.error && <span className="sync-error" role="alert">{sync.error}</span>}
    </div>
  );
}
