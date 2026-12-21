// ============================================================================
// API extendida de useMidiPlayer (contrato para la UI de transporte MIDI)
// ============================================================================
export interface MidiBarInfo {
  /** Índice de compás, 1-based. */
  index: number;
  /** Segundo (timeline original del MIDI) donde empieza el compás. */
  start: number;
  /** Segundo donde termina. */
  end: number;
  bpm?: number;
  numerator?: number;
  denominator?: number;
}

export interface MidiMarkerInfo {
  /** Tiempo en segundos (timeline original). Acepta también timeSec/t. */
  time?: number;
  timeSec?: number;
  t?: number;
  text?: string;
}

export interface MidiPlayerExt {
  isLoaded: boolean;
  currentTime: number;
  duration: number;

  play: () => void | Promise<void>;
  pause: () => void;
  stop: () => void;

  /** Salta a un tiempo (segundos, timeline original). */
  seek?: (timeSec: number) => void;

  /** Volumen máster 0..1. */
  setVolume?: (v: number) => void;
  volume?: number;

  /** Escala de tempo: >1 más rápido. Afecta velocidad real, no unidades de timeline. */
  tempoScale?: number;
  setTempoScale?: (scale: number) => void;

  /** BPM base del MIDI (primer tempo del tempoMap) y BPM efectivo = base * tempoScale. */
  baseBpm?: number;
  effectiveBpm?: number;

  /** Grid de compases ya calculado por el parser/hook (timeline original). */
  bars?: MidiBarInfo[];

  /** Markers opcionales del MIDI (para sync automático por secciones). */
  markers?: MidiMarkerInfo[];

  /** Tempo map y compases si el parser los expone (para fallback de grid). */
  tempoMap?: Array<{ time?: number; timeSec?: number; t?: number; bpm: number }>;
  timeSignatures?: Array<{
    time?: number; timeSec?: number; t?: number;
    numerator: number; denominator: number;
  }>;

  /** Opcional: compás/tiempo actual para el readout. */
  getBarBeat?: (t?: number) => {
    bar: number;
    beat: number;
    numerator?: number;
    denominator?: number;
    bpm?: number;
  } | null;
}

export function asMidiPlayerExt(player: unknown): MidiPlayerExt {
  return player as MidiPlayerExt;
}