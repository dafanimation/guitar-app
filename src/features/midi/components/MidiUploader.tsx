// ============================================================================
// GuitarAPP · Uploader de MIDI (asociado a una canción)
// Ubicación: src/features/midi/components/MidiUploader.tsx
// v1.1.0
//
// Cambios v1.1.0:
//   · M4: integra <MidiTrackList /> para togglear pistas por instrumento.
//   · Nueva prop onTracksChange para avisar al player.
//
// Responsabilidades:
//   · Botón "Añadir MIDI" (file picker)
//   · Mostrar info del MIDI cargado (nombre, duración, pistas, BPM inicial)
//   · Lista de pistas con toggle por pista (M4)
//   · Botón "Eliminar MIDI"
//   · Errores claros si el archivo es inválido
// ============================================================================
import { useRef, useState, type ChangeEvent } from 'react';
import { useMidiTrack } from '@/features/midi/hooks/useMidiTrack';
import { getInitialBpm } from '@/features/midi/parser';
import { MidiTrackList } from './MidiTrackList';

interface MidiUploaderProps {
  songId: string;
  onUploaded?: (trackId: string) => void;
  onRemoved?: () => void;
  /** M4: se llama tras persistir un toggle de pista (para recargar el player). */
  onTracksChange?: () => void;
  compact?: boolean;
}

export function MidiUploader({
  songId, onUploaded, onRemoved, onTracksChange, compact = false,
}: MidiUploaderProps) {
  const { track, loading, upload, remove } = useMidiTrack(songId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await upload(file);
      onUploaded?.(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el MIDI.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    if (!window.confirm('¿Eliminar el MIDI asociado a esta canción?')) return;
    setBusy(true);
    try {
      await remove();
      onRemoved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="practice-muted">Cargando MIDI…</p>;
  }

  if (!track) {
    return (
      <div className={`midi-uploader${compact ? ' midi-uploader-compact' : ''}`}>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="practice-primary"
        >
          {busy ? 'Cargando…' : '🎼 Añadir MIDI'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".mid,.midi,audio/midi,audio/x-midi"
          style={{ display: 'none' }}
          onChange={(e) => void handleFile(e)}
        />
        {error && <p className="practice-error">{error}</p>}
        {!compact && (
          <p className="practice-muted" style={{ fontSize: '0.75rem' }}>
            Archivo .mid con pistas (bajo, órgano, batería…). Se usará como
            backing track y guía de tempo.
          </p>
        )}
      </div>
    );
  }

  const initialBpm = getInitialBpm(track.tempoMap);
  const tempoChanges = track.tempoMap.length;

  return (
    <div className={`midi-uploader midi-uploader-loaded${compact ? ' midi-uploader-compact' : ''}`}>
      <div className="midi-summary">
        <strong>🎼 {track.fileName}</strong>
        <span className="practice-muted" style={{ fontSize: '0.75rem' }}>
          {track.durationSec.toFixed(1)} s · {track.tracks.length} pista{track.tracks.length === 1 ? '' : 's'} · {initialBpm} BPM
          {tempoChanges > 1 ? ` · ${tempoChanges} cambios de tempo` : ''}
        </span>
      </div>

      {/* M4: lista de pistas con icono + toggle persistente */}
      <MidiTrackList track={track} onTracksChange={onTracksChange} />

      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
          Cambiar MIDI
        </button>
        <button type="button" className="record-button" onClick={() => void handleRemove()} disabled={busy}>
          Eliminar MIDI
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".mid,.midi,audio/midi,audio/x-midi"
          style={{ display: 'none' }}
          onChange={(e) => void handleFile(e)}
        />
      </div>
      {error && <p className="practice-error">{error}</p>}
    </div>
  );
}