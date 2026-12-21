// ============================================================================
// GuitarAPP · Hook para gestionar el MIDI asociado a una canción
// Ubicación: src/features/midi/hooks/useMidiTrack.ts
// v1.0.0
// Responsabilidades:
//   · Cargar el MidiTrack (metadata) asociado a `songId`
//   · Subir un nuevo archivo MIDI (parse + guardar metadata + blob)
//   · Borrar el MIDI de la canción
//   · Adjuntar/desadjuntar el id al campo Song.midiTrackId
// ============================================================================
import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/db';
import type { MidiTrack } from '@/types/song';
import { parseMidi } from '@/features/midi/parser';

const DEVICE_ID = 'local-device';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  throw new Error('El navegador no soporta generación segura de UUID.');
}

export interface UseMidiTrackResult {
  track: MidiTrack | null;
  loading: boolean;
  /** Sube y asocia un archivo MIDI a la canción. */
  upload: (file: File) => Promise<MidiTrack>;
  /** Desasocia y borra el MIDI. */
  remove: () => Promise<void>;
  /** Releer desde Dexie (por si hubo sync externo). */
  refresh: () => Promise<void>;
}

export function useMidiTrack(songId: string | null): UseMidiTrackResult {
  const [track, setTrack] = useState<MidiTrack | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!songId) { setTrack(null); return; }
    try {
      const song = await db.songs.get(songId);
      const trackId = song?.midiTrackId;
      if (!trackId) { setTrack(null); return; }
      const found = await db.midiTracks.get(trackId);
      setTrack(found ?? null);
    } catch (err) {
      console.error('[midi] Error cargando track', err);
      setTrack(null);
    }
  }, [songId]);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
  }, [refresh]);

  const upload = useCallback(async (file: File): Promise<MidiTrack> => {
    if (!songId) throw new Error('No hay canción seleccionada.');

    // Validar extensión / mime
    const okExt = /\.mid$|\.midi$/i.test(file.name);
    if (!okExt) throw new Error('El archivo debe ser .mid o .midi');

    const arrayBuffer = await file.arrayBuffer();
    const parsed = parseMidi(arrayBuffer);
    if (parsed.durationSec <= 0 || parsed.tracks.length === 0) {
      throw new Error('El archivo MIDI no contiene pistas con notas.');
    }

    const now = Date.now();
    const id = generateId();

    const midiTrack: MidiTrack = {
      id,
      songId,
      fileName: file.name,
      durationSec: parsed.durationSec,
      ppq: parsed.ppq,
      tempoMap: parsed.tempoMap,
      timeSignatures: parsed.timeSignatures,
      tracks: parsed.tracks,
      fileSize: file.size,
      createdAt: now,
      updatedAt: now,
      deviceId: DEVICE_ID,
      syncState: 'dirty',
    };

    // Guardar metadata + blob + link en Song (transacción atómica local)
    await db.transaction('rw', db.midiTracks, db.midiBlobs, db.songs, async () => {
      await db.midiTracks.put(midiTrack);
      await db.midiBlobs.put({ id, blob: file, fileName: file.name });

      const song = await db.songs.get(songId);
      if (!song) throw new Error('Canción no encontrada.');

      // Borrar MIDI anterior si existía (cascada)
      const prevId = song.midiTrackId;
      if (prevId && prevId !== id) {
        await db.midiTracks.delete(prevId);
        await db.midiBlobs.delete(prevId);
      }

      await db.songs.put({
        ...song,
        midiTrackId: id,
        updatedAt: now,
        syncState: 'dirty',
      });
    });

    setTrack(midiTrack);
    return midiTrack;
  }, [songId]);

  const remove = useCallback(async () => {
    if (!songId) return;
    await db.transaction('rw', db.midiTracks, db.midiBlobs, db.songs, async () => {
      const song = await db.songs.get(songId);
      const id = song?.midiTrackId;
      if (!id) return;
      await db.midiTracks.update(id, {
        updatedAt: Date.now(),
        syncState: 'deleted',
      });
      await db.midiBlobs.delete(id);
      if (song) {
        await db.songs.put({
          ...song,
          midiTrackId: undefined,
          updatedAt: Date.now(),
          syncState: 'dirty',
        });
      }
    });
    setTrack(null);
  }, [songId]);

  return { track, loading, upload, remove, refresh };
}