// ============================================================================
// GuitarAPP · Servicio de sincronización con Supabase
// Ubicación: src/features/sync/syncService.ts
// v1.2.0
// Cambios:
//   · Llamada a syncMidiTracks() al final de syncLibrary (songs + folders
//     + tags + midi).
// ============================================================================
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GuitarDatabase } from '@/lib/db';
import type { Folder, Song } from '@/types/song';
import { syncMidiTracks } from '@/features/sync/midiSync';

export type SyncLibraryResult = {
  uploaded: number;
  downloaded: number;
  deleted: number;
  foldersUploaded: number;
  foldersDownloaded: number;
  foldersDeleted: number;
  tagsUploaded: number;
  tagsDownloaded: number;
  tagsDeleted: number;
  midiUploaded: number;
  midiDownloaded: number;
  midiDeleted: number;
};

export class SyncError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'SyncError';
  }
}

function isPermissionError(error: { code?: string; message?: string }): boolean {
  return error.code === '42501'
    || /row.level security|rls|permission denied|forbidden/i.test(error.message ?? '');
}

function getRemoteUpdatedAt(row: Record<string, unknown>): number {
  const value = row.updated_at;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  return 0;
}

function sanitizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
}

// ── Carpetas (LWW) ──────────────────────────────────────────────────────
async function syncFolders(
  supabase: SupabaseClient,
  database: GuitarDatabase,
  userId: string,
): Promise<{ uploaded: number; downloaded: number; deleted: number }> {
  let uploaded = 0;
  let downloaded = 0;
  let deleted = 0;

  const dirty = await database.folders.where('syncState').equals('dirty').toArray();
  for (const folder of dirty) {
    const payload = {
      id: folder.id,
      user_id: userId,
      name: folder.name,
      sort_order: folder.order,
      updated_at: Number.isFinite(folder.updatedAt) ? Math.trunc(folder.updatedAt) : 0,
      device_id: folder.deviceId,
    };
    const { error } = await supabase.from('folders').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('[Sync] Error subiendo carpeta', folder.id, error.message);
      continue;
    }
    await database.folders.update(folder.id, { syncState: 'synced' });
    uploaded += 1;
  }

  const pendingDelete = await database.folders.where('syncState').equals('deleted').toArray();
  for (const folder of pendingDelete) {
    const { error } = await supabase
      .from('folders')
      .delete()
      .eq('id', folder.id)
      .eq('user_id', userId);
    if (error) {
      console.warn('[Sync] Error eliminando carpeta', folder.id, error.message);
      continue;
    }
    await database.folders.delete(folder.id);
    deleted += 1;
  }

  const { data, error } = await supabase
    .from('folders')
    .select('*')
    .eq('user_id', userId);

  if (error || !data) {
    console.warn('[Sync] Error descargando carpetas', error?.message);
    return { uploaded, downloaded, deleted };
  }

  for (const remote of data as Record<string, unknown>[]) {
    if (typeof remote.id !== 'string' || typeof remote.name !== 'string') continue;

    const remoteUpdatedAt = getRemoteUpdatedAt(remote);
    const local = await database.folders.get(remote.id);

    if (local?.syncState === 'dirty' || local?.syncState === 'deleted') continue;
    if (local && remoteUpdatedAt <= local.updatedAt) continue;

    const folder: Folder = {
      id: remote.id,
      name: remote.name,
      order: typeof remote.sort_order === 'number' ? remote.sort_order : 0,
      createdAt: typeof remote.created_at === 'string'
        ? Date.parse(remote.created_at) || remoteUpdatedAt
        : remoteUpdatedAt,
      updatedAt: remoteUpdatedAt,
      deviceId: typeof remote.device_id === 'string' ? remote.device_id : 'cloud',
      syncState: 'synced',
    };
    await database.folders.put(folder);
    downloaded += 1;
  }

  return { uploaded, downloaded, deleted };
}

// ── Etiquetas (LWW) ────────────────────────────────────────────────────
async function syncTags(
  supabase: SupabaseClient,
  database: GuitarDatabase,
  userId: string,
): Promise<{ uploaded: number; downloaded: number; deleted: number }> {
  let uploaded = 0;
  let downloaded = 0;
  let deleted = 0;

  const dirty = await database.tags.where('syncState').equals('dirty').toArray();
  for (const tag of dirty) {
    const payload = {
      id: tag.id,
      user_id: userId,
      name: tag.name,
      sort_order: tag.order,
      updated_at: Number.isFinite(tag.updatedAt) ? Math.trunc(tag.updatedAt) : 0,
      device_id: tag.deviceId,
    };
    const { error } = await supabase.from('tags').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('[Sync] Error subiendo etiqueta', tag.id, error.message);
      continue;
    }
    await database.tags.update(tag.id, { syncState: 'synced' });
    uploaded += 1;
  }

  const pendingDelete = await database.tags.where('syncState').equals('deleted').toArray();
  for (const tag of pendingDelete) {
    const { error } = await supabase
      .from('tags')
      .delete()
      .eq('id', tag.id)
      .eq('user_id', userId);
    if (error) {
      console.warn('[Sync] Error eliminando etiqueta', tag.id, error.message);
      continue;
    }
    await database.tags.delete(tag.id);
    deleted += 1;
  }

  const { data, error } = await supabase
    .from('tags')
    .select('*')
    .eq('user_id', userId);

  if (error || !data) {
    console.warn('[Sync] Error descargando etiquetas', error?.message);
    return { uploaded, downloaded, deleted };
  }

  for (const remote of data as Record<string, unknown>[]) {
    if (typeof remote.id !== 'string' || typeof remote.name !== 'string') continue;
    const remoteUpdatedAt = getRemoteUpdatedAt(remote);
    const local = await database.tags.get(remote.id);

    if (local?.syncState === 'dirty' || local?.syncState === 'deleted') continue;
    if (local && remoteUpdatedAt <= local.updatedAt) continue;

    await database.tags.put({
      id: remote.id,
      name: remote.name,
      order: typeof remote.sort_order === 'number' ? remote.sort_order : 0,
      createdAt: typeof remote.created_at === 'string'
        ? Date.parse(remote.created_at) || remoteUpdatedAt
        : remoteUpdatedAt,
      updatedAt: remoteUpdatedAt,
      deviceId: typeof remote.device_id === 'string' ? remote.device_id : 'cloud',
      syncState: 'synced',
    });
    downloaded += 1;
  }

  return { uploaded, downloaded, deleted };
}

// ── Sincronización principal ────────────────────────────────────────────
export async function syncLibrary(
  supabase: SupabaseClient,
  database: GuitarDatabase,
): Promise<SyncLibraryResult> {
  if (!navigator.onLine) throw new SyncError('No hay conexión a internet.', 'OFFLINE');

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) {
    throw new SyncError(
      isPermissionError(authError) ? 'No tienes permisos para acceder a la cuenta.' : 'No se pudo validar la sesión.',
      authError.code,
    );
  }

  const userId = authData.user?.id;
  if (!userId) throw new SyncError('Debes iniciar sesión para sincronizar.', 'UNAUTHENTICATED');

  const result: SyncLibraryResult = {
    uploaded: 0, downloaded: 0, deleted: 0,
    foldersUploaded: 0, foldersDownloaded: 0, foldersDeleted: 0,
    tagsUploaded: 0, tagsDownloaded: 0, tagsDeleted: 0,
    midiUploaded: 0, midiDownloaded: 0, midiDeleted: 0,
  };

  // ── 1) Subir canciones dirty / deleted ────────────────────────────────
  const queue = await database.songs
    .where('syncState')
    .anyOf(['dirty', 'deleted'])
    .toArray();

  for (const localSong of queue) {
    if (localSong.syncState === 'deleted') {
      const { error } = await supabase
        .from('songs')
        .delete()
        .eq('id', localSong.id)
        .eq('user_id', userId);
      if (error) {
        throw new SyncError(
          isPermissionError(error) ? 'Permisos insuficientes: revisa las políticas RLS de Supabase.' : `No se pudo eliminar la canción desde la nube: ${error.message}`,
          error.code,
        );
      }
      await database.songs.delete(localSong.id);
      result.deleted += 1;
      continue;
    }

    const dbPayload = {
      id: localSong.id,
      user_id: userId,
      title: localSong.title,
      artist: localSong.artist,
      key: localSong.key,
      transpose_offset: localSong.transposeOffset,
      capo: localSong.capo,
      bpm: localSong.bpm,
      chord_variants: localSong.chordVariants,
      folder_id: localSong.folderId ?? null,
      tags: localSong.tags ?? [],
      device_id: localSong.deviceId,
      sections: localSong.sections,
      midi_track_id: localSong.midiTrackId ?? null,
      updated_at: Number.isFinite(localSong.updatedAt)
        ? Math.trunc(localSong.updatedAt)
        : 0,
    };

    console.log('[Sync] Usuario autenticado:', { userId, email: authData.user?.email });
    console.log('[Sync] Payload exacto a subir:', dbPayload);

    const { data, error } = await supabase
      .from('songs')
      .upsert(dbPayload, { onConflict: 'id' })
      .select('*');

    console.log('[Sync] Respuesta Supabase subida:', { data, error });

    if (error) {
      throw new SyncError(
        isPermissionError(error) ? 'Permisos insuficientes: revisa las políticas RLS de Supabase.' : `No se pudo subir la canción: ${error.message}`,
        error.code,
      );
    }

    await database.songs.update(localSong.id, { syncState: 'synced' });
    result.uploaded += 1;
  }

  // ── 2) Bajar canciones ────────────────────────────────────────────────
  console.log('[Sync] Descargando canciones para usuario:', userId);
  const { data, error } = await supabase
    .from('songs')
    .select('*')
    .eq('user_id', userId);

  console.log('[Sync] Respuesta Supabase descarga:', { data, error });

  if (error) {
    throw new SyncError(
      isPermissionError(error) ? 'Permisos insuficientes: revisa las políticas RLS de Supabase.' : `No se pudieron descargar las canciones: ${error.message}`,
      error.code,
    );
  }

  const remoteSongs = (data ?? []) as Record<string, unknown>[];
  for (const remote of remoteSongs) {
    if (typeof remote.id !== 'string') continue;

    const remoteUpdatedAt = getRemoteUpdatedAt(remote);
    const existingLocalSong = await database.songs.get(remote.id);

    if (existingLocalSong?.syncState === 'dirty' || existingLocalSong?.syncState === 'deleted') continue;
    if (existingLocalSong && remoteUpdatedAt <= existingLocalSong.updatedAt) continue;

    const downloadedSong: Song = {
      id: remote.id,
      title: typeof remote.title === 'string' ? remote.title : 'Canción sin título',
      artist: typeof remote.artist === 'string' ? remote.artist : '',
      key: typeof remote.key === 'string' ? remote.key : '',
      transposeOffset: typeof remote.transpose_offset === 'number' ? remote.transpose_offset : 0,
      capo: typeof remote.capo === 'number' ? remote.capo : 0,
      bpm: typeof remote.bpm === 'number' ? remote.bpm : undefined,
      chordVariants: Array.isArray(remote.chord_variants)
        ? remote.chord_variants as Song['chordVariants']
        : [],
      folderId: typeof remote.folder_id === 'string' ? remote.folder_id : null,
      tags: sanitizeTags(remote.tags),
      deviceId: typeof remote.device_id === 'string' ? remote.device_id : 'remote',
      midiTrackId: typeof remote.midi_track_id === 'string' ? remote.midi_track_id : undefined,
      sections: Array.isArray(remote.sections)
        ? remote.sections as Song['sections']
        : [],
      updatedAt: remoteUpdatedAt,
      syncState: 'synced',
    };

    await database.songs.put(downloadedSong);
    result.downloaded += 1;
  }

  // ── 3) Carpetas ───────────────────────────────────────────────────────
  try {
    const folderRes = await syncFolders(supabase, database, userId);
    result.foldersUploaded = folderRes.uploaded;
    result.foldersDownloaded = folderRes.downloaded;
    result.foldersDeleted = folderRes.deleted;
  } catch (folderErr) {
    console.warn('[Sync] Error sincronizando carpetas:', folderErr);
  }

  // ── 4) Etiquetas ──────────────────────────────────────────────────────
  try {
    const tagRes = await syncTags(supabase, database, userId);
    result.tagsUploaded = tagRes.uploaded;
    result.tagsDownloaded = tagRes.downloaded;
    result.tagsDeleted = tagRes.deleted;
  } catch (tagErr) {
    console.warn('[Sync] Error sincronizando etiquetas:', tagErr);
  }

  // ── 5) MIDI (metadata + blob Storage) ─────────────────────────────────
  try {
    const midiRes = await syncMidiTracks(supabase, database, userId);
    result.midiUploaded = midiRes.uploaded;
    result.midiDownloaded = midiRes.downloaded;
    result.midiDeleted = midiRes.deleted;
  } catch (midiErr) {
    console.warn('[Sync] Error sincronizando MIDI:', midiErr);
  }

  return result;
}