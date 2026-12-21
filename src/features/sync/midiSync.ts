// ============================================================================
// GuitarAPP · Sincronización de pistas MIDI (metadata + blob en Storage)
// Ubicación: src/features/sync/midiSync.ts
// v1.0.0
// Responsabilidades:
//   · Subir `midiTracks` con syncState='dirty' + su blob a Supabase Storage
//     (bucket `midi-files`, path `{userId}/{midiId}.mid`).
//   · Borrar en remoto los `syncState='deleted'` (metadata + blob).
//   · Bajar `midi_tracks` con LWW y descargar el blob si falta localmente.
//   · Relacionar `song.midiTrackId` si la canción local existe sin link.
// ============================================================================
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GuitarDatabase } from '@/lib/db';
import type { MidiTrack, MidiTempoEvent, MidiTrackInfo } from '@/types/song';

function getRemoteUpdatedAt(row: Record<string, unknown>): number {
  const value = row.updated_at;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
    const ts = Date.parse(value);
    if (Number.isFinite(ts)) return ts;
  }
  return 0;
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function arrayOr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export interface SyncMidiResult {
  uploaded: number;
  downloaded: number;
  deleted: number;
}

export async function syncMidiTracks(
  supabase: SupabaseClient,
  database: GuitarDatabase,
  userId: string,
): Promise<SyncMidiResult> {
  let uploaded = 0;
  let downloaded = 0;
  let deleted = 0;

  // ── 1) Subir dirty (metadata + blob a Storage) ───────────────────────
  const dirty = await database.midiTracks.where('syncState').equals('dirty').toArray();
  for (const track of dirty) {
    let storagePath = track.storagePath;

    // Si no hay storagePath pero sí blob local, subir blob primero
    if (!storagePath) {
      const blobRow = await database.midiBlobs.get(track.id);
      if (blobRow) {
        const path = `${userId}/${track.id}.mid`;
        const { error: uploadError } = await supabase.storage
          .from('midi-files')
          .upload(path, blobRow.blob, { upsert: true, contentType: 'audio/midi' });
        if (uploadError) {
          console.warn('[midiSync] Error subiendo blob', track.id, uploadError.message);
          continue; // se queda dirty para reintentar
        }
        storagePath = path;
        await database.midiTracks.update(track.id, { storagePath });
      }
    }

    if (!storagePath) {
      console.warn('[midiSync] Track sin blob ni storagePath, se omite:', track.id);
      continue;
    }

    const payload = {
      id: track.id,
      user_id: userId,
      song_id: track.songId,
      file_name: track.fileName,
      duration_sec: track.durationSec,
      ppq: track.ppq,
      tempo_map: track.tempoMap,
      time_signatures: track.timeSignatures,
      tracks: track.tracks,
      storage_path: storagePath,
      file_size: track.fileSize,
      updated_at: Number.isFinite(track.updatedAt) ? Math.trunc(track.updatedAt) : 0,
      device_id: track.deviceId,
    };

    const { error } = await supabase.from('midi_tracks').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('[midiSync] Error subiendo metadata', track.id, error.message);
      continue;
    }
    await database.midiTracks.update(track.id, { syncState: 'synced' });
    uploaded += 1;
  }

  // ── 2) Borrar deleted (Storage + metadata) ───────────────────────────
  const pendingDelete = await database.midiTracks.where('syncState').equals('deleted').toArray();
  for (const track of pendingDelete) {
    if (track.storagePath) {
      await supabase.storage.from('midi-files').remove([track.storagePath]);
    }
    const { error } = await supabase
      .from('midi_tracks')
      .delete()
      .eq('id', track.id)
      .eq('user_id', userId);
    if (error) {
      console.warn('[midiSync] Error eliminando metadata', track.id, error.message);
      continue;
    }
    await database.midiTracks.delete(track.id);
    await database.midiBlobs.delete(track.id);
    deleted += 1;
  }

  // ── 3) Bajar (metadata + blob si falta) ──────────────────────────────
  const { data, error } = await supabase
    .from('midi_tracks')
    .select('*')
    .eq('user_id', userId);

  if (error || !data) {
    console.warn('[midiSync] Error descargando midi_tracks', error?.message);
    return { uploaded, downloaded, deleted };
  }

  for (const remote of data as Record<string, unknown>[]) {
    if (typeof remote.id !== 'string' || typeof remote.song_id !== 'string') continue;

    const remoteUpdatedAt = getRemoteUpdatedAt(remote);
    const local = await database.midiTracks.get(remote.id);

    if (local?.syncState === 'dirty' || local?.syncState === 'deleted') continue;
    if (local && remoteUpdatedAt <= local.updatedAt) continue;

    const track: MidiTrack = {
      id: remote.id,
      songId: remote.song_id,
      fileName: stringOr(remote.file_name, 'midi.mid'),
      durationSec: numberOr(remote.duration_sec, 0),
      ppq: numberOr(remote.ppq, 480),
      tempoMap: arrayOr<MidiTempoEvent>(remote.tempo_map),
      timeSignatures: arrayOr<MidiTrack['timeSignatures'][number]>(remote.time_signatures),
      tracks: arrayOr<MidiTrackInfo>(remote.tracks),
      storagePath: typeof remote.storage_path === 'string' ? remote.storage_path : undefined,
      fileSize: numberOr(remote.file_size, 0),
      createdAt: typeof remote.created_at === 'string'
        ? (Date.parse(remote.created_at) || remoteUpdatedAt)
        : remoteUpdatedAt,
      updatedAt: remoteUpdatedAt,
      deviceId: stringOr(remote.device_id, 'cloud'),
      syncState: 'synced',
    };

    await database.midiTracks.put(track);

    // Descargar blob si no está local
    const hasBlob = await database.midiBlobs.get(track.id);
    if (!hasBlob && track.storagePath) {
      const { data: blobData, error: dlError } = await supabase.storage
        .from('midi-files')
        .download(track.storagePath);
      if (blobData && !dlError) {
        await database.midiBlobs.put({
          id: track.id,
          blob: blobData,
          fileName: track.fileName,
        });
      } else if (dlError) {
        console.warn('[midiSync] Error bajando blob', track.id, dlError.message);
      }
    }

    // Relacionar song local si existe y no tenía midiTrackId
    const localSong = await database.songs.get(track.songId);
    if (localSong && !localSong.midiTrackId) {
      await database.songs.put({
        ...localSong,
        midiTrackId: track.id,
        // No forzamos dirty si no era; solo link local.
      });
    }

    downloaded += 1;
  }

  return { uploaded, downloaded, deleted };
}