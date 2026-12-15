import type { SupabaseClient } from '@supabase/supabase-js';
import type { GuitarDatabase } from '@/lib/db';
import type { Song } from '@/types/song';

export type SyncLibraryResult = {
  uploaded: number;
  downloaded: number;
  deleted: number;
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

  const result: SyncLibraryResult = { uploaded: 0, downloaded: 0, deleted: 0 };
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
      device_id: localSong.deviceId,
      sections: localSong.sections,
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
      deviceId: typeof remote.device_id === 'string' ? remote.device_id : 'remote',
      sections: Array.isArray(remote.sections)
        ? remote.sections as Song['sections']
        : [],
      updatedAt: remoteUpdatedAt,
      syncState: 'synced',
    };

    await database.songs.put(downloadedSong);
    result.downloaded += 1;
  }

  return result;
}
