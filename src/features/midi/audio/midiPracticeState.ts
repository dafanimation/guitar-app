// ============================================================================
// Estado de práctica MIDI por canción (persistido en Dexie · Song.midiPractice)
//   · syncMode:   'auto' | 'manual'   (anclas vs automático)
//   · tempoScale: number              (0.25..4 · escala de velocidad MIDI)
//   · offsetMs:   number              (latencia de salida · [-2000..+2000])
//   · anchors:    SyncAnchor[]        (anclas manuales)
//
// Se guarda como campo embebido en Song (`midiPractice`). Se migran
// automáticamente los `syncAnchors` legacy si existen.
// ============================================================================
import { db } from '@/lib/db';
import type { SyncAnchor } from './syncAnchors';

export interface MidiPracticeState {
  syncMode: 'auto' | 'manual';
  tempoScale: number;
  offsetMs: number;
  anchors: SyncAnchor[];
}

export const DEFAULT_MIDI_PRACTICE_STATE: MidiPracticeState = {
  syncMode: 'auto',
  tempoScale: 1,
  offsetMs: 0,
  anchors: [],
};

function safeNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeClamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function safeAnchors(v: unknown): SyncAnchor[] {
  if (!Array.isArray(v)) return [];
  const out: SyncAnchor[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as { t?: unknown; chordIndex?: unknown };
    const t = safeNumber(a.t, NaN);
    const chordIndex = safeNumber(a.chordIndex, NaN);
    if (Number.isFinite(t) && Number.isFinite(chordIndex)) {
      out.push({ t, chordIndex });
    }
  }
  return out.sort((x, y) => x.t - y.t);
}

export async function loadMidiPracticeState(songId: string): Promise<MidiPracticeState> {
  try {
    const song = await db.songs.get(songId);
    if (!song) return DEFAULT_MIDI_PRACTICE_STATE;

    const raw = (song as unknown as {
      midiPractice?: Partial<MidiPracticeState>;
      syncAnchors?: SyncAnchor[];
    });

    const legacyAnchors = safeAnchors(raw.syncAnchors);
    const embeddedAnchors = safeAnchors(raw.midiPractice?.anchors);

    return {
      syncMode: raw.midiPractice?.syncMode === 'manual' ? 'manual' : 'auto',
      tempoScale: safeClamp(safeNumber(raw.midiPractice?.tempoScale, 1), 0.25, 4),
      offsetMs: safeClamp(safeNumber(raw.midiPractice?.offsetMs, 0), -2000, 2000),
      anchors: embeddedAnchors.length > 0 ? embeddedAnchors : legacyAnchors,
    };
  } catch (err) {
    console.error('[midiPracticeState] load failed', err);
    return DEFAULT_MIDI_PRACTICE_STATE;
  }
}

export async function saveMidiPracticeState(
  songId: string,
  state: MidiPracticeState,
): Promise<void> {
  try {
    const song = await db.songs.get(songId);
    if (!song) return;
    await db.songs.put({
      ...(song as object),
      midiPractice: {
        syncMode: state.syncMode,
        tempoScale: safeClamp(safeNumber(state.tempoScale, 1), 0.25, 4),
        offsetMs: safeClamp(safeNumber(state.offsetMs, 0), -2000, 2000),
        anchors: safeAnchors(state.anchors),
      },
    } as never);
  } catch (err) {
    console.error('[midiPracticeState] save failed', err);
  }
}