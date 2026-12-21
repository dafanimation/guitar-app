// ============================================================================
// GuitarAPP · Lista de pistas MIDI (M4)
// Ubicación: src/features/midi/components/MidiTrackList.tsx
// v1.0.0
//
// Responsabilidades:
//   · Pintar cada pista del MIDI con icono según instrumento/canal
//   · Toggle on/off que persiste en MidiTrack.tracks[i].defaultEnabled
//   · Avisar al consumidor (onTracksChange) para que el player recargue
//
// No depende de un tipo concreto de MidiTrack: usa una interfaz estructural,
// así compila aunque tu `types.ts` cambie de forma.
// ============================================================================
import { useState } from 'react';
import { db } from '@/lib/db';

export interface MidiTrackEntry {
  id?: string;
  name?: string;
  instrument?: string;
  channel?: number;
  program?: number;
  noteCount?: number;
  defaultEnabled?: boolean;
}

export interface MidiTrackLike {
  id: string;
  tracks: MidiTrackEntry[];
}

interface MidiTrackListProps {
  track: MidiTrackLike;
  /** Se invoca después de persistir un toggle. */
  onTracksChange?: () => void;
  /** Pista que está sonando (para resaltar); opcional. */
  activeTrackIndex?: number | null;
}

// ── Icono por instrumento (heurística) ────────────────────────────────────
function instrumentIcon(t: MidiTrackEntry): string {
  // Canal 10 GM = percusión
  if (t.channel === 10) return '🥁';

  const text = `${t.name ?? ''} ${t.instrument ?? ''}`.toLowerCase();

  if (/drum|perc|kick|snare|hi.?hat|bat(?:ter[ií]a)?|tom|c[ií]mbal/.test(text)) return '🥁';
  if (/bass|bajo|contrabass/.test(text)) return '🎸';
  if (/string|cuerda|viol[ií]n|viola|cello|orchestra/.test(text)) return '🎻';
  if (/brass|metal|trumpet|trombone|horn|sax|trompeta|tromb[oó]n/.test(text)) return '🎺';
  if (/piano|keys?|organ|synth|[óo]rgano/.test(text)) return '🎹';
  if (/guitar|guitarra/.test(text)) return '🎸';

  // Fallback por programa GM
  const p = t.program;
  if (typeof p === 'number') {
    if (p >= 32 && p <= 39) return '🎸';
    if (p >= 40 && p <= 55) return '🎻';
    if (p >= 56 && p <= 71) return '🎺';
    if (p >= 0 && p <= 31) return '🎹';
    if (p >= 72 && p <= 95) return '🎹';
  }
  return '🎹';
}

export function MidiTrackList({ track, onTracksChange, activeTrackIndex }: MidiTrackListProps) {
  const [busy, setBusy] = useState(false);

  const handleToggle = async (idx: number, enabled: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const updatedTracks = track.tracks.map((t, i) =>
        i === idx ? { ...t, defaultEnabled: enabled } : t,
      );
      // `update` es seguro en tipos; el `as any` evita peleas con tipos de
      // MidiTrack que no conocemos (tracks embebido).
      await db.midiTracks.update(track.id, { tracks: updatedTracks } as never);
      onTracksChange?.();
    } catch (err) {
      console.error('MidiTrackList: no se pudo persistir el toggle', err);
    } finally {
      setBusy(false);
    }
  };

  if (!track.tracks || track.tracks.length === 0) return null;

  return (
    <section className="midi-track-list" aria-label="Pistas del MIDI">
      <header className="midi-track-list-header">
        <strong>Pistas ({track.tracks.length})</strong>
        <span className="midi-track-list-hint">Toca para silenciar / activar</span>
      </header>

      <ul className="midi-track-list-items">
        {track.tracks.map((t, i) => {
          const enabled = t.defaultEnabled !== false; // default ON
          const isActive = activeTrackIndex === i;
          const label = t.name || `Pista ${i + 1}`;
          const key = t.id ?? `${i}-${label}`;
          return (
            <li
              key={key}
              className={`midi-track-item${enabled ? ' enabled' : ' muted'}${isActive ? ' active' : ''}`}
            >
              <button
                type="button"
                className="midi-track-toggle"
                onClick={() => void handleToggle(i, !enabled)}
                aria-pressed={enabled}
                title={enabled ? `Silenciar ${label}` : `Activar ${label}`}
                disabled={busy}
              >
                <span className="midi-track-icon" aria-hidden="true">
                  {instrumentIcon(t)}
                </span>
                <span className="midi-track-name">{label}</span>
                <span className="midi-track-state" aria-hidden="true">
                  {enabled ? '🔊' : '🔇'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}