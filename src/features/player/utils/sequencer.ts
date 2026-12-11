/** Flattens a song's chord positions into playback order. */
import type { Song } from '@/types/song';

export interface SequencedChord {
  chord: string;
  lineIndex: number;
  sectionIndex: number;
  globalIndex: number;
}

export function flattenChords(song: Song): SequencedChord[] {
  const chords: SequencedChord[] = [];

  song.sections.forEach((section, sectionIndex) => {
    section.lines.forEach((line, lineIndex) => {
      line.chords.forEach((position) => {
        chords.push({
          chord: position.chord,
          lineIndex,
          sectionIndex,
          globalIndex: chords.length,
        });
      });
    });
  });

  return chords;
}
