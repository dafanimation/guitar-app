/** Typed chord dictionary for responsive guitar diagrams. */
export type Fret = number | 'x' | 0;

export interface ChordVariation {
  id: string;
  frets: Fret[];
  fingers: number[];
  baseFret?: number;
}

export interface ChordEntry {
  name: string;
  variations: ChordVariation[];
}

export const CHORD_DICTIONARY: Record<string, ChordEntry> = {
  C: { name: 'C', variations: [
    { id: 'open', frets: ['x', 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  ] },
  Cmaj7: { name: 'Cmaj7', variations: [
    { id: 'open', frets: ['x', 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  ] },
  D: { name: 'D', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  ] },
  Dm: { name: 'Dm', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  ] },
  E: { name: 'E', variations: [
    { id: 'open', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  ] },
  Em: { name: 'Em', variations: [
    { id: 'open', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
    { id: 'barre', frets: [0, 0, 2, 4, 5, 4], fingers: [0, 0, 1, 2, 4, 3], baseFret: 5 },
  ] },
  Em6: { name: 'Em6', variations: [
    { id: 'open', frets: [0, 2, 2, 0, 2, 0], fingers: [0, 2, 3, 0, 1, 0] },
  ] },
  F: { name: 'F', variations: [
    { id: 'open', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1] },
  ] },
  'F#': { name: 'F#', variations: [
    { id: 'barre', frets: [2, 4, 4, 3, 2, 2], fingers: [1, 3, 4, 2, 1, 1], baseFret: 2 },
  ] },
  G: { name: 'G', variations: [
    { id: 'open', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  ] },
  Am: { name: 'Am', variations: [
    { id: 'open', frets: ['x', 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
    { id: 'barre', frets: [5, 7, 7, 5, 5, 5], fingers: [1, 3, 4, 1, 1, 1], baseFret: 5 },
  ] },
  A: { name: 'A', variations: [
    { id: 'open', frets: ['x', 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  ] },
  B: { name: 'B', variations: [
    { id: 'barre', frets: [2, 2, 4, 4, 4, 2], fingers: [1, 1, 3, 4, 4, 1], baseFret: 2 },
  ] },
  B7: { name: 'B7', variations: [
    { id: 'open', frets: [2, 2, 1, 2, 0, 2], fingers: [1, 1, 1, 2, 0, 3] },
  ] },
  Am7: { name: 'Am7', variations: [
    { id: 'open', frets: ['x', 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  ] },
  C7: { name: 'C7', variations: [
    { id: 'open', frets: ['x', 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  ] },
  Dm7: { name: 'Dm7', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1] },
  ] },
  G7: { name: 'G7', variations: [
    { id: 'open', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  ] },
  Asus4: { name: 'Asus4', variations: [
    { id: 'open', frets: ['x', 0, 2, 2, 3, 0], fingers: [0, 0, 2, 3, 4, 0] },
  ] },
  Dsus2: { name: 'Dsus2', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0] },
  ] },
  Dsus4: { name: 'Dsus4', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3] },
  ] },
  Esus4: { name: 'Esus4', variations: [
    { id: 'open', frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0] },
  ] },
  Fm: { name: 'Fm', variations: [
    { id: 'barre', frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], baseFret: 1 },
  ] },
  Cm: { name: 'Cm', variations: [
    { id: 'barre', frets: ['x', 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], baseFret: 3 },
  ] },
  Asus2: { name: 'Asus2', variations: [
    { id: 'open', frets: ['x', 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0] },
  ] },
  Bm: { name: 'Bm', variations: [
    { id: 'barre', frets: ['x', 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2 },
  ] },
  'F#m': { name: 'F#m', variations: [
    { id: 'barre', frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], baseFret: 2 },
  ] },
  'C#': { name: 'C#', variations: [
    { id: 'barre', frets: ['x', 4, 6, 6, 6, 4], fingers: [0, 1, 3, 4, 4, 1], baseFret: 4 },
  ] },
  'C#m': { name: 'C#m', variations: [
    { id: 'barre', frets: ['x', 4, 6, 6, 5, 4], fingers: [0, 1, 3, 4, 2, 1], baseFret: 4 },
  ] },
  'G#m': { name: 'G#m', variations: [
    { id: 'barre', frets: [4, 6, 6, 4, 4, 4], fingers: [1, 3, 4, 1, 1, 1], baseFret: 4 },
  ] },
  'D#m': { name: 'D#m', variations: [
    { id: 'barre', frets: ['x', 'x', 1, 3, 4, 2], fingers: [0, 0, 1, 3, 4, 2], baseFret: 1 },
  ] },
  Gm: { name: 'Gm', variations: [
    { id: 'barre', frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3 },
  ] },
  Bb: { name: 'Bb', variations: [
    { id: 'barre', frets: ['x', 1, 3, 3, 3, 1], fingers: [0, 1, 2, 3, 4, 1], baseFret: 1 },
  ] },
  Eb: { name: 'Eb', variations: [
    { id: 'barre', frets: ['x', 'x', 5, 4, 4, 3], fingers: [0, 0, 3, 2, 1, 1], baseFret: 3 },
  ] },
  A7: { name: 'A7', variations: [
    { id: 'open', frets: ['x', 0, 2, 0, 2, 0], fingers: [0, 0, 1, 0, 2, 0] },
  ] },
  E7: { name: 'E7', variations: [
    { id: 'open', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  ] },
  D7: { name: 'D7', variations: [
    { id: 'open', frets: ['x', 'x', 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  ] },
  Em7: { name: 'Em7', variations: [
    { id: 'open', frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0] },
  ] },
};

export function findChordEntry(name: string): ChordEntry | null {
  const direct = CHORD_DICTIONARY[name];
  if (direct) return direct;

  const cleaned = name.replace(/\([^)]*\)/g, '').replace(/\/.+$/, '').trim();
  return CHORD_DICTIONARY[cleaned] ?? null;
}
