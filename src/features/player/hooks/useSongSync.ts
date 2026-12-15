/** Debounced, tonal-tolerant synchronization state machine for Play mode. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SequencedChord } from '@/features/player/utils/sequencer';

export interface SongSyncResult {
  activeChordIndex: number;
  activeLineIndex: number;
  activeSectionIndex: number;
  lastMatchedChord: string | null;
  advanceManual: () => void;
  retreatManual: () => void;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function parseChord(chord: string): { root: string; minor: boolean; baseRoot: string } {
  const cleaned = chord.replace(/\s+/g, '').replace(/\([^)]*\)/g, '').replace(/\/.+$/, '');
  const match = cleaned.match(/^([A-G](?:#|b)?)/);
  const rawRoot = match?.[1] ?? cleaned;
  const root = rawRoot.replace('♭', 'b');
  return {
    root,
    minor: /m(?!aj)/.test(cleaned),
    baseRoot: root,
  };
}

function normalizeFlatRoot(root: string): string {
  const flats: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  return flats[root] ?? root;
}

function triadNotes(chord: string): string[] {
  const parsed = parseChord(chord);
  const normalizedRoot = normalizeFlatRoot(parsed.baseRoot);
  const rootIndex = NOTE_NAMES.indexOf(normalizedRoot);
  if (rootIndex < 0) return [];

  const thirdOffset = parsed.minor ? 3 : 4;
  return [
    NOTE_NAMES[rootIndex],
    NOTE_NAMES[(rootIndex + thirdOffset) % 12],
    NOTE_NAMES[(rootIndex + 7) % 12],
  ];
}

function detectedMatchesChord(detectedChord: string, expectedChord: string): boolean {
  const detected = parseChord(detectedChord);
  const expectedNotes = triadNotes(expectedChord);
  const detectedRoot = normalizeFlatRoot(detected.root);
  const detectedMatchesRoot = expectedNotes.includes(detectedRoot);
  const exactRoot = normalizeFlatRoot(parseChord(expectedChord).root);

  if (normalizeChord(detectedChord) === normalizeChord(expectedChord)) return true;
  if (detectedMatchesRoot) return true;
  return detectedRoot === exactRoot;
}

function detectedNotesMatchChord(detectedNotes: string[], expectedChord: string): boolean {
  const expectedNotes = triadNotes(expectedChord);
  const normalizedDetected = detectedNotes.map(normalizeFlatRoot);
  const triadMatches = expectedNotes.filter((note) => normalizedDetected.includes(note)).length;
  if (triadMatches >= 2) return true;

  const parsed = parseChord(expectedChord);
  return normalizedDetected.includes(normalizeFlatRoot(parsed.root));
}

function normalizeChord(chord: string): string {
  return chord.replace(/\s+/g, '').replace(/\([^)]*\)/g, '').replace(/\/.+$/, '').toLowerCase();
}

export function useSongSync(
  expectedChords: SequencedChord[],
  detectedChord: string,
  confidence: number,
  enabled: boolean,
  detectedNotes: string[] = [],
): SongSyncResult {
  const [activeChordIndex, setActiveChordIndex] = useState(0);
  const [lastMatchedChord, setLastMatchedChord] = useState<string | null>(null);
  const matchedTimerRef = useRef<number | null>(null);
  const candidateRef = useRef<{ target: number; since: number } | null>(null);

  const activeChord = expectedChords[activeChordIndex];
  const activeLineIndex = activeChord?.lineIndex ?? 0;
  const activeSectionIndex = activeChord?.sectionIndex ?? 0;

  const advanceManual = useCallback(() => {
    setActiveChordIndex((current) => expectedChords.length === 0
      ? 0
      : Math.min(expectedChords.length - 1, current + 1));
  }, [expectedChords]);

  const retreatManual = useCallback(() => {
    setActiveChordIndex((current) => Math.max(0, current - 1));
  }, []);

  useEffect(() => setActiveChordIndex(0), [expectedChords]);

  useEffect(() => {
    if (!enabled || (!detectedChord && detectedNotes.length === 0) || expectedChords.length === 0) {
      candidateRef.current = null;
      return;
    }

    setActiveChordIndex((current) => {
      const nextIndex = Math.min(expectedChords.length - 1, current + 1);

      const targetMatches = (chord: string) => {
        const parsedExpected = parseChord(chord);
        const expectedRoot = normalizeFlatRoot(parsedExpected.root);
        const rootPresent = detectedNotes
          .map(normalizeFlatRoot)
          .includes(expectedRoot);
        const directMatch = detectedChord
          ? detectedMatchesChord(detectedChord, chord)
          : false;
        const triadOrRootMatch = detectedNotesMatchChord(detectedNotes, chord);

        if (rootPresent) return confidence >= 0.30;
        if (triadOrRootMatch) return confidence >= 0.30;
        return confidence >= 0.6 && directMatch;
      };

      const nextMatches = nextIndex !== current
        && targetMatches(expectedChords[nextIndex].chord);
      const currentMatches = targetMatches(expectedChords[current].chord);

      if (!nextMatches && !currentMatches) {
        candidateRef.current = null;
        return current;
      }

      const targetIndex = nextMatches ? nextIndex : current + (currentMatches ? 1 : 0);
      if (targetIndex <= current) {
        candidateRef.current = null;
        return current;
      }

      const now = performance.now();
      if (!candidateRef.current || candidateRef.current.target !== targetIndex) {
        candidateRef.current = { target: targetIndex, since: now };
        return current;
      }

      if (now - candidateRef.current.since < 100) return current;
      candidateRef.current = null;
      return targetIndex;
    });
  }, [detectedChord, detectedNotes, confidence, enabled, expectedChords]);

  useEffect(() => {
    if (activeChordIndex < expectedChords.length) {
      setLastMatchedChord(expectedChords[activeChordIndex].chord);
    } else {
      setLastMatchedChord(null);
    }
  }, [activeChordIndex, expectedChords]);

  useEffect(() => {
    if (lastMatchedChord && matchedTimerRef.current === null) {
      matchedTimerRef.current = window.setTimeout(() => {
        setLastMatchedChord(null);
        matchedTimerRef.current = null;
      }, 500);
    }
  }, [lastMatchedChord]);

  return { activeChordIndex, activeLineIndex, activeSectionIndex, lastMatchedChord, advanceManual, retreatManual };
}
