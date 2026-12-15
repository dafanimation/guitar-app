// ============================================================================
// GuitarAPP · Motor de sincronización para Modo Play
// Ubicación: src/features/player/hooks/useSongSync.ts
// Versión:   1.2.0
//
// Correcciones aplicadas:
//   · Evita que activeChordIndex salga de rango (causa de la pantalla en blanco
//     al llegar al último acorde: antes hacía expectedChords[current].chord
//     cuando current === length).
//   · Expone `songEnded` para mostrar el diálogo de fin de canción.
//   · Expone `restart()` para reiniciar la sincronización desde el principio.
//   · Cooldown de 350 ms tras cada avance para no saltar varias líneas
//     cuando un mismo acorde (ej. Am) se mantiene sonando.
//   · Tolerancia tonal: acepta nombre exacto, raíz dentro de la tríada,
//     coincidencia parcial de notas del cromagrama.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SequencedChord } from '@/features/player/utils/sequencer';

export interface SongSyncResult {
  activeChordIndex: number;
  activeLineIndex: number;
  activeSectionIndex: number;
  lastMatchedChord: string | null;
  /** true cuando estamos en el último acorde de la canción */
  songEnded: boolean;
  advanceManual: () => void;
  retreatManual: () => void;
  /** Vuelve al primer acorde y limpia el estado interno */
  restart: () => void;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_MAP: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#',
};

function normalizeFlatRoot(root: string): string {
  return FLAT_MAP[root] ?? root;
}

function normalizeChord(chord: string): string {
  return chord
    .replace(/\s+/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\/.+$/, '')
    .toLowerCase();
}

function parseChord(chord: string): { root: string; minor: boolean } {
  const cleaned = chord.replace(/\s+/g, '').replace(/\([^)]*\)/g, '').replace(/\/.+$/, '');
  const match = cleaned.match(/^([A-G](?:#|b)?)/);
  const rawRoot = match?.[1] ?? cleaned;
  return {
    root: normalizeFlatRoot(rawRoot.replace('♭', 'b')),
    minor: /m(?!aj)/.test(cleaned),
  };
}

function triadNotes(chord: string): string[] {
  const parsed = parseChord(chord);
  const rootIndex = NOTE_NAMES.indexOf(parsed.root);
  if (rootIndex < 0) return [];
  const third = parsed.minor ? 3 : 4;
  return [
    NOTE_NAMES[rootIndex],
    NOTE_NAMES[(rootIndex + third) % 12],
    NOTE_NAMES[(rootIndex + 7) % 12],
  ];
}

/** Compara un acorde detectado con el esperado tolerando ambigüedad tonal. */
function detectedChordMatches(
  detectedChord: string,
  expectedChord: string,
  confidence: number,
): boolean {
  if (!detectedChord) return false;
  const detected = parseChord(detectedChord);
  const expected = parseChord(expectedChord);
  const triad = triadNotes(expectedChord);

  if (normalizeChord(detectedChord) === normalizeChord(expectedChord)) {
    return confidence >= 0.22;   // antes 0.30 → coincide con minConfidence del detector
  }
  if (triad.includes(detected.root)) {
    return confidence >= 0.28;   // antes 0.35
  }
  return detected.root === expected.root && confidence >= 0.32;   // antes 0.40
}

function detectedNotesMatch(
  detectedNotes: string[],
  expectedChord: string,
  confidence: number,
): boolean {
  if (detectedNotes.length === 0) return false;
  const expected = parseChord(expectedChord);
  const triad = triadNotes(expectedChord);
  const normalized = detectedNotes.map(normalizeFlatRoot);

  const rootPresent = normalized.includes(expected.root);
  const triadHits = triad.filter((n) => normalized.includes(n)).length;

  if (rootPresent) return confidence >= 0.20;       // antes 0.25
  if (triadHits >= 2) return confidence >= 0.22;    // antes 0.28
  if (triadHits >= 1) return confidence >= 0.28;    // antes 0.35
  return false;
}


// ... (código anterior de helpers parseChord / triadNotes / detectedChordMatches / detectedNotesMatch sin cambios)

export function useSongSync(
  expectedChords: SequencedChord[],
  detectedChord: string,
  confidence: number,
  enabled: boolean,
  detectedNotes: string[] = [],
): SongSyncResult {
  const [activeChordIndex, setActiveChordIndexState] = useState(0);
  const [lastMatchedChord, setLastMatchedChord] = useState<string | null>(null);

  const activeChordIndexRef = useRef(0);
  const matchedTimerRef = useRef<number | null>(null);
  const candidateRef = useRef<{ target: number; since: number } | null>(null);
  const cooldownUntilRef = useRef<number>(0);

  const lastIndex = Math.max(0, expectedChords.length - 1);
  const safeIndex = Math.max(0, Math.min(lastIndex, activeChordIndex));
  const activeChord = expectedChords[safeIndex];
  const activeLineIndex = activeChord?.lineIndex ?? 0;
  const activeSectionIndex = activeChord?.sectionIndex ?? 0;
  const songEnded = expectedChords.length > 0 && safeIndex >= lastIndex;

  // Setter centralizado: mantiene el ref sincronizado con el estado
  const setIndex = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(lastIndex, next));
    activeChordIndexRef.current = clamped;
    setActiveChordIndexState(clamped);
  }, [lastIndex]);

  const advanceManual = useCallback(() => {
    if (expectedChords.length === 0) return;
    cooldownUntilRef.current = performance.now() + 250;
    setIndex(activeChordIndexRef.current + 1);
  }, [expectedChords.length, setIndex]);

  const retreatManual = useCallback(() => {
    cooldownUntilRef.current = performance.now() + 250;
    setIndex(activeChordIndexRef.current - 1);
  }, [setIndex]);

  const restart = useCallback(() => {
    cooldownUntilRef.current = 0;
    candidateRef.current = null;
    setIndex(0);
    setLastMatchedChord(null);
  }, [setIndex]);

  // Reiniciar al cambiar de canción
  useEffect(() => {
    activeChordIndexRef.current = 0;
    setActiveChordIndexState(0);
    candidateRef.current = null;
    cooldownUntilRef.current = 0;
    setLastMatchedChord(null);
  }, [expectedChords]);

  // Motor de avance automático (SIN side-effects dentro de updaters)
  useEffect(() => {
    if (!enabled || expectedChords.length === 0) {
      candidateRef.current = null;
      return;
    }
    if (!detectedChord && detectedNotes.length === 0) {
      candidateRef.current = null;
      return;
    }
    const now = performance.now();
    if (now < cooldownUntilRef.current) return;

    const current = Math.max(0, Math.min(lastIndex, activeChordIndexRef.current));
    const currentChord = expectedChords[current]?.chord;
    if (!currentChord) return;

    const hasNext = current < lastIndex;
    const nextChord = hasNext ? expectedChords[current + 1]?.chord : undefined;

    const matches = (chord?: string): boolean => {
      if (!chord) return false;
      return (
        detectedChordMatches(detectedChord, chord, confidence) ||
        detectedNotesMatch(detectedNotes, chord, confidence)
      );
    };

    const currentMatches = matches(currentChord);
    const nextMatches = matches(nextChord);

    let targetIndex = current;
    if (hasNext && nextMatches) targetIndex = current + 1;
    else if (hasNext && currentMatches) targetIndex = current + 1;

    if (targetIndex <= current) {
      candidateRef.current = null;
      return;
    }

    if (!candidateRef.current || candidateRef.current.target !== targetIndex) {
      candidateRef.current = { target: targetIndex, since: now };
      return;
    }
    if (now - candidateRef.current.since < 120) return;

    candidateRef.current = null;
    cooldownUntilRef.current = now + 350;
    setIndex(targetIndex);
  }, [detectedChord, detectedNotes, confidence, enabled, expectedChords, lastIndex, setIndex]);

  // Resaltado temporal del acorde alcanzado
  useEffect(() => {
    if (safeIndex < expectedChords.length) {
      setLastMatchedChord(expectedChords[safeIndex].chord);
    } else {
      setLastMatchedChord(null);
    }
  }, [safeIndex, expectedChords]);

  useEffect(() => {
    if (lastMatchedChord && matchedTimerRef.current === null) {
      matchedTimerRef.current = window.setTimeout(() => {
        setLastMatchedChord(null);
        matchedTimerRef.current = null;
      }, 500);
    }
    return () => {
      if (matchedTimerRef.current !== null) {
        window.clearTimeout(matchedTimerRef.current);
        matchedTimerRef.current = null;
      }
    };
  }, [lastMatchedChord]);

  return {
    activeChordIndex: safeIndex,
    activeLineIndex,
    activeSectionIndex,
    lastMatchedChord,
    songEnded,
    advanceManual,
    retreatManual,
    restart,
  };
}