// ============================================================================
// GuitarAPP · Motor de sincronización para Modo Play
// Ubicación: src/features/player/hooks/useSongSync.ts
// Versión:   1.3.0
//
// Cambios v1.3:
//   · Matching MÁS ESTRICTO:
//       - Exact match (mismo acorde normalizado) → confianza ≥ 0.30
//       - Misma raíz con distinta calidad (A vs Am) → confianza ≥ 0.42
//       - Se ELIMINA "raíz detectada dentro de la tríada esperada": un Am
//         (raíz A) coincidía con F#m (A=3ª) y D7 (A=5ª) → avances en cascada.
//   · detectedNotesMatch: exige raíz + (tercera o quinta) o tercera+quinta;
//     una sola nota ya no basta.
//   · Ventana de confirmación: 200 ms (antes 120).
//   · Cooldown tras avance: 900 ms (antes 350). Evita dobles saltos con el
//     mismo acorde sostenido.
//   · Cooldown manual: 400 ms para que el auto-avance no pise el salto manual.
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

/** Devuelve [root, third, fifth] de la tríada mayor/menor del acorde. */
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

/** ¿El acorde detectado encaja con el esperado? Matching ESTRICTO. */
function detectedChordMatches(
  detectedChord: string,
  expectedChord: string,
  confidence: number,
): boolean {
  if (!detectedChord) return false;
  const detected = parseChord(detectedChord);
  const expected = parseChord(expectedChord);

  // Coincidencia exacta (Am === Am, A7 === A7, …)
  if (normalizeChord(detectedChord) === normalizeChord(expectedChord)) {
    return confidence >= 0.30;
  }
  // Misma raíz con distinta calidad (A vs Am, D vs D7) → más exigente
  if (detected.root === expected.root) {
    return confidence >= 0.42;
  }
  // NO aceptar "raíz dentro de la tríada" (causa de avances en cascada)
  return false;
}

/** ¿Las notas del cromagrama encajan con la tríada esperada? */
function detectedNotesMatch(
  detectedNotes: string[],
  expectedChord: string,
  confidence: number,
): boolean {
  if (detectedNotes.length === 0) return false;
  const triad = triadNotes(expectedChord);
  if (triad.length < 3) return false;
  const [root, third, fifth] = triad;
  const set = new Set(detectedNotes.map(normalizeFlatRoot));

  const rootPresent = set.has(root);
  const thirdPresent = set.has(third);
  const fifthPresent = set.has(fifth);

  // Raíz + (tercera o quinta) → evidencia fuerte
  if (rootPresent && (thirdPresent || fifthPresent)) return confidence >= 0.30;
  // Solo raíz → evidencia moderada, más exigente
  if (rootPresent) return confidence >= 0.45;
  // Tercera + quinta sin raíz (posible inversión) → muy exigente
  if (thirdPresent && fifthPresent) return confidence >= 0.45;
  return false;
}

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

  const setIndex = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(lastIndex, next));
    activeChordIndexRef.current = clamped;
    setActiveChordIndexState(clamped);
  }, [lastIndex]);

  const advanceManual = useCallback(() => {
    if (expectedChords.length === 0) return;
    cooldownUntilRef.current = performance.now() + 400;
    setIndex(activeChordIndexRef.current + 1);
  }, [expectedChords.length, setIndex]);

  const retreatManual = useCallback(() => {
    cooldownUntilRef.current = performance.now() + 400;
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

  // Motor de avance automático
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
    // Ventana de confirmación 200 ms (antes 120)
    if (now - candidateRef.current.since < 200) return;

    candidateRef.current = null;
    // Cooldown 900 ms tras avance (antes 350)
    cooldownUntilRef.current = now + 900;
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