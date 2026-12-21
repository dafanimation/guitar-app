// ============================================================================
// GuitarAPP · Hook CRUD de carpetas (Dexie + LWW sync)
// Ubicación: src/features/library/hooks/useFolders.ts
// v1.1.0
// Cambios:
//   · refresh filtra carpetas con syncState='deleted' (ya borradas en local
//     pero pendientes de sincronizar).
//   · deleteFolder mueve las canciones a folderId=null dentro de transacción.
// ============================================================================
import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/db';
import type { Folder } from '@/types/song';

const DEVICE_ID = 'local-device';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  throw new Error('El navegador no soporta generación segura de UUID.');
}

export interface UseFoldersResult {
  folders: Folder[];
  loading: boolean;
  createFolder: (name: string) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useFolders(): UseFoldersResult {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const list = await db.folders.toArray();
    const visible = list.filter((f) => f.syncState !== 'deleted');
    visible.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    setFolders(visible);
  }, []);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
  }, [refresh]);

  const createFolder = useCallback(async (name: string): Promise<Folder> => {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('El nombre no puede estar vacío.');
    const all = await db.folders.toArray();
    const nextOrder = all.reduce((m, f) => Math.max(m, f.order), -1) + 1;
    const now = Date.now();
    const folder: Folder = {
      id: generateId(),
      name: trimmed,
      order: nextOrder,
      createdAt: now,
      updatedAt: now,
      deviceId: DEVICE_ID,
      syncState: 'dirty',
    };
    await db.folders.put(folder);
    await refresh();
    return folder;
  }, [refresh]);

  const renameFolder = useCallback(async (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await db.folders.update(id, {
      name: trimmed,
      updatedAt: Date.now(),
      syncState: 'dirty',
    });
    await refresh();
  }, [refresh]);

  const deleteFolder = useCallback(async (id: string) => {
    // Las canciones que estaban en esa carpeta pasan a la raíz (folderId = null)
    await db.transaction('rw', db.songs, db.folders, async () => {
      await db.songs.where('folderId').equals(id).modify((song) => {
        song.folderId = null;
        song.updatedAt = Date.now();
        song.syncState = 'dirty';
      });
      await db.folders.update(id, {
        updatedAt: Date.now(),
        syncState: 'deleted',
      });
    });
    await refresh();
  }, [refresh]);

  return { folders, loading, createFolder, renameFolder, deleteFolder, refresh };
}