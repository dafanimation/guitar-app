// ============================================================================
// GuitarAPP · Parser MIDI
// Ubicación: src/features/midi/parser.ts
// v1.0.0
// Convierte un ArrayBuffer de archivo .mid en metadata estructurada:
//   · duración total, ppq, tempoMap (tempo variable), timeSignatures
//   · lista de pistas con instrumento, canal, nº de notas
// No extrae notas; eso se hará en M5/M6 (al playback con Tone.js).
// ============================================================================
import { Midi } from '@tonejs/midi';
import type { MidiTrackInfo, MidiTempoEvent } from '@/types/song';

export interface ParsedMidi {
  durationSec: number;
  ppq: number;
  tempoMap: MidiTempoEvent[];
  timeSignatures: Array<{ ticks: number; timeSignature: [number, number] }>;
  tracks: MidiTrackInfo[];
}

/** Percusión heurística: batería/percusión suele ser canal 10 (index 9)
 *  y nombre "Drums" / "Percussion" / instrumento que contenga "drum". */
function isPercussionTrack(name: string, instrument: string, channel: number): boolean {
  if (channel === 9) return true;
  const low = `${name} ${instrument}`.toLowerCase();
  return /drum|percussion|kit|hat|snare|kick/.test(low);
}

/**
 * Parsea un archivo .mid y devuelve la metadata necesaria para almacenarlo,
 * mostrar pistas y alinear el tempo. No guarda el binario (eso lo hace el caller).
 */
export function parseMidi(arrayBuffer: ArrayBuffer): ParsedMidi {
  const midi = new Midi(arrayBuffer);

  const tempoMap: MidiTempoEvent[] = (midi.header.tempos ?? []).map((t) => ({
    tick: t.ticks,
    // t.time puede ser undefined en algunos archivos/versiones de la lib.
    // Si falta, caemos a 0 (la primera marca es en t=0).
    timeSec: typeof t.time === 'number' ? t.time : 0,
    bpm: t.bpm,
  }));

  // Si el MIDI no trae ningún tempo, asumimos 120 BPM en t=0
  if (tempoMap.length === 0) {
    tempoMap.push({ tick: 0, timeSec: 0, bpm: 120 });
  }

  const timeSignatures = (midi.header.timeSignatures ?? []).map((ts) => ({
    ticks: ts.ticks,
    timeSignature: ts.timeSignature as [number, number],
  }));

  const tracks: MidiTrackInfo[] = midi.tracks
    .map((track, index) => {
      const name = track.name?.trim() || track.instrument?.name || `Pista ${index + 1}`;
      const instrument = track.instrument?.name || 'unknown';
      return {
        id: `track-${index}`,
        name,
        instrument,
        channel: track.channel,
        noteCount: track.notes.length,
        defaultEnabled: !isPercussionTrack(name, instrument, track.channel),
      };
    })
    .filter((t) => t.noteCount > 0);   // descartar pistas vacías

  return {
    durationSec: midi.duration,
    ppq: midi.header.ppq,
    tempoMap,
    timeSignatures,
    tracks,
  };
}

/** BPM inicial del MIDI (útil para "Adoptar tempo MIDI"). */
export function getInitialBpm(tempoMap: MidiTempoEvent[]): number {
  if (tempoMap.length === 0) return 120;
  return Math.round(tempoMap[0].bpm);
}

/** BPM en un instante dado (segundos), recorriendo el tempoMap. */
export function getBpmAt(tempoMap: MidiTempoEvent[], timeSec: number): number {
  if (tempoMap.length === 0) return 120;
  let bpm = tempoMap[0].bpm;
  for (const ev of tempoMap) {
    if (ev.timeSec <= timeSec) bpm = ev.bpm;
    else break;
  }
  return Math.round(bpm);
}