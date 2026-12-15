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
  updatedAt: number;
  deviceId: string;
  syncState: SyncState;
}
