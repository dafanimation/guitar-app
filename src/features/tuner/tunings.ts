// ============================================================================
// GuitarAPP · Catálogo de afinaciones de guitarra
// Ubicación: src/features/tuner/tunings.ts
// versión 2.1.0
// Datos puros (sin React) — importable desde SettingsContext, TunerDisplay,
// TunerWindow y SettingsFloatingMenu.
//
// Frecuencias calculadas con A4 = 440 Hz:
//   D2  73.42   Eb2  77.78   E2   82.41   G2   98.00
//   Ab2 103.83  A2  110.00   Db3 138.59   D3  146.83
//   Gb3 185.00  G3  196.00   Bb3 233.08   B3  246.94
//   D4  293.66  Eb4 311.13   E4  329.63
//
// Posiciones de cuerda: 6ª (más grave) → 1ª (más aguda).
// ============================================================================

export type TunerId = 'standard' | 'dropD' | 'halfStep' | 'openG';

export interface TuningString {
  /** Nombre de la nota (p. ej. "E2", "Eb4"). */
  label: string;
  /** Frecuencia esperada en Hz (A4 = 440). */
  freq: number;
  /** Valor MIDI de la nota (para emparejar con el detector). */
  midi: number;
  /** Posición de la cuerda en la guitarra (6ª, 5ª, …). */
  position: string;
}

export interface TunerTuning {
  id: TunerId;
  label: string;
  description: string;
  strings: TuningString[];
}

export const TUNINGS: Record<TunerId, TunerTuning> = {
  standard: {
    id: 'standard',
    label: 'Estándar (E A D G B E)',
    description: 'Afinación estándar de guitarra — de 6ª a 1ª: E2 A2 D3 G3 B3 E4.',
    strings: [
      { label: 'E2', freq: 82.41, midi: 40, position: '6ª' },
      { label: 'A2', freq: 110.00, midi: 45, position: '5ª' },
      { label: 'D3', freq: 146.83, midi: 50, position: '4ª' },
      { label: 'G3', freq: 196.00, midi: 55, position: '3ª' },
      { label: 'B3', freq: 246.94, midi: 59, position: '2ª' },
      { label: 'E4', freq: 329.63, midi: 64, position: '1ª' },
    ],
  },
  dropD: {
    id: 'dropD',
    label: 'Drop D (D A D G B E)',
    description: 'Solo la 6ª cuerda baja un tono (E2 → D2).',
    strings: [
      { label: 'D2', freq: 73.42, midi: 38, position: '6ª' },
      { label: 'A2', freq: 110.00, midi: 45, position: '5ª' },
      { label: 'D3', freq: 146.83, midi: 50, position: '4ª' },
      { label: 'G3', freq: 196.00, midi: 55, position: '3ª' },
      { label: 'B3', freq: 246.94, midi: 59, position: '2ª' },
      { label: 'E4', freq: 329.63, midi: 64, position: '1ª' },
    ],
  },
  halfStep: {
    id: 'halfStep',
    label: 'Medio tono abajo (Eb Ab Db Gb Bb Eb)',
    description: 'Todas las cuerdas un semitono por debajo de estándar.',
    strings: [
      { label: 'Eb2', freq: 77.78, midi: 39, position: '6ª' },
      { label: 'Ab2', freq: 103.83, midi: 44, position: '5ª' },
      { label: 'Db3', freq: 138.59, midi: 49, position: '4ª' },
      { label: 'Gb3', freq: 185.00, midi: 54, position: '3ª' },
      { label: 'Bb3', freq: 233.08, midi: 58, position: '2ª' },
      { label: 'Eb4', freq: 311.13, midi: 63, position: '1ª' },
    ],
  },
  openG: {
    id: 'openG',
    label: 'Open G (D G D G B D)',
    description: 'Afinación abierta de Sol: 6ª D2, 5ª G2, 4ª D3, 3ª G3, 2ª B3, 1ª D4.',
    strings: [
      { label: 'D2', freq: 73.42, midi: 38, position: '6ª' },
      { label: 'G2', freq: 98.00, midi: 43, position: '5ª' },
      { label: 'D3', freq: 146.83, midi: 50, position: '4ª' },
      { label: 'G3', freq: 196.00, midi: 55, position: '3ª' },
      { label: 'B3', freq: 246.94, midi: 59, position: '2ª' },
      { label: 'D4', freq: 293.66, midi: 62, position: '1ª' },
    ],
  },
};

/** Orden en el que aparecen en selectores. */
export const TUNING_ORDER: TunerId[] = ['standard', 'dropD', 'halfStep', 'openG'];

/** Devuelve la afinación (o estándar si el id es inválido/nulo). */
export function getTuning(id: TunerId | undefined | null): TunerTuning {
  if (id && TUNINGS[id]) return TUNINGS[id];
  return TUNINGS.standard;
}

/** Encuentra la cuerda cuyo MIDI coincide con el detectado. */
export function findStringByMidi(
  tuning: TunerTuning,
  midi: number,
): TuningString | null {
  return tuning.strings.find((s) => s.midi === midi) ?? null;
}