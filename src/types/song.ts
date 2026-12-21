/** Types that describe a parsed guitar song and its editable variations. */
export type SectionType =
  | 'verse'
  | 'chorus'
  | 'tab'
  | 'solo'
  | 'intro'
  | 'interlude'
  | 'custom';

export type SyncState = 'local' | 'pending' | 'dirty' | 'deleted' | 'synced';

export interface ChordPosition {
  chord: string;
  index: number;
  variantId?: string;
}

export interface Line {
  text: string;
  chords: ChordPosition[];
  tab: string[];
  annotation: string;
}

export interface ChordVariant {
  id: string;
  frets: number[];
  label: string;
}

export interface SectionVariant {
  id: string;
  label: string;
  lines: Line[];
}

export interface Section {
  type: SectionType;
  label: string;
  lines: Line[];
  variants: SectionVariant[];
  activeVariantId?: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;
  transposeOffset: number;
  capo: number;
  bpm?: number;
  chordVariants: ChordVariant[];
  sections: Section[];
    /** ID de carpeta o null si está en la raíz. */
  folderId: string | null;
  /** Etiquetas libres (estilos, moods, etc.). */
  tags: string[];
    /** ID del MidiTrack asociado, si lo hay. */
  midiTrackId?: string;
  updatedAt: number;
  deviceId: string;
  syncState: SyncState;
}
/** Carpeta plana para organizar canciones en la biblioteca. */
export interface Folder {
  id: string;
  name: string;
  /** Orden manual en la UI (0, 1, 2…). */
  order: number;
  createdAt: number;
  updatedAt: number;
  deviceId: string;
  syncState: 'synced' | 'dirty' | 'deleted';
}
/** Etiqueta del registry (creada explícitamente por el usuario).
 *  Las canciones siguen usando `tags: string[]` (nombres).
 *  Este registro permite que existan etiquetas "vacías" (sin canciones)
 *  que aparecen en sidebar y en autocomplete del editor. */
export interface Tag {
  id: string;
  name: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  deviceId: string;
  syncState: 'synced' | 'dirty' | 'deleted';
}
// ── MIDI backing track ────────────────────────────────────────────────

/** Pista individual dentro del archivo MIDI (bajo, órgano, batería…). */
export interface MidiTrackInfo {
  id: string;
  name: string;
  instrument: string;
  channel: number;
  noteCount: number;
  /** Por defecto ON salvo percusión. */
  defaultEnabled: boolean;
}

/** Cambio de tempo del MIDI (permite tempo variable). */
export interface MidiTempoEvent {
  tick: number;
  timeSec: number;
  bpm: number;
}

/** Metadata de un MIDI asociado a una canción. */
export interface MidiTrack {
  id: string;
  songId: string;
  fileName: string;
  durationSec: number;
  ppq: number;
  tempoMap: MidiTempoEvent[];
  timeSignatures: Array<{ ticks: number; timeSignature: [number, number] }>;
  tracks: MidiTrackInfo[];
  /** Ruta en Supabase Storage (opcional, para sync entre dispositivos). */
  storagePath?: string;
  /** Tamaño en bytes del archivo original. */
  fileSize: number;
  createdAt: number;
  updatedAt: number;
  deviceId: string;
  syncState: 'synced' | 'dirty' | 'deleted';
}

/** Evento en la línea de tiempo de acordes extraída del MIDI o alineada
 *  con la letra. Se usa en M5/M6 para barra de progreso y auto-scroll. */
export interface ChordTimelineEvent {
  chord: string;
  startSec: number;
  durationSec: number;
  /** Índice en flattenChords(song) si se ha alineado con la letra. */
  chordIndex?: number;
  /** ¿Proviene de detección automática del MIDI o de la letra? */
  source: 'midi' | 'lyrics';
}