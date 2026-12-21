// ============================================================================
// GuitarAPP · Modo Ensayo v5.3.0
// Ubicación: src/features/practice/pages/PracticePage.tsx
//
// Novedades v5.3.0:
//   · M4: MidiUploader recibe `onTracksChange` → recarga de pistas al togglear.
//     Se re-monta MidiUploader con `key` para forzar re-lectura de useMidiTrack.
//   · M5: alineación visual con el MIDI.
//       - `midiSync` calcula {index, progress} a partir de currentTime / duration.
//       - `chordMap` mapea índice global → (section, line, chordInLine).
//       - ChordLine recibe activeChordIndex + chordProgress para pintar la
//         barra de duración del acorde activo.
//       - Detector y ChordBank muestran el acorde "efectivo" (MIDI manda si
//         hay MIDI; si no, cae a `useSongSync`).
//   · M6: auto-scroll guiado por MIDI.
//       - Cuando hay MIDI + transport=playing, scrollTop se deriva de
//         currentTime / duration (lineal sobre el scrollHeight). El rAF
//         "clásico" y el modo BPM se desactivan en ese caso.
//
// Novedades v5.2.1:
//   · `handlePause` atiende 'counting' y 'playing'.
//   · `handleRestart` sin duplicado.
//
// Novedades v5.2.0:
//   · closeOverlay detiene mic + grabadora.
//   · ESC usa closeOverlay vía ref.
//   · useSongSync solo activo con transport === 'playing'.
//   · Barra de toggles en cabecera.
// ============================================================================
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Rnd } from 'react-rnd';
import { GripHorizontal } from 'lucide-react';
import { db } from '@/lib/db';
import { AudioLevelMeter } from '@/features/practice/components/AudioLevelMeter';
import { AudioSpectrum } from '@/features/practice/components/AudioSpectrum';
import { Metronome } from '@/features/practice/components/Metronome';
import { useAudioRecorder } from '@/features/practice/hooks/useAudioRecorder';
import { useMicrophone } from '@/features/practice/hooks/useMicrophone';
import { useChordDetector } from '@/features/player/hooks/useChordDetector';
import { useSongSync } from '@/features/player/hooks/useSongSync';
import { normalizeLyricText, useVoiceSync } from '@/features/player/hooks/useVoiceSync';
import { flattenChords } from '@/features/player/utils/sequencer';
import { ChordLine } from '@/features/player/components/ChordLine';
import { ChordBank } from '@/features/player/components/ChordBank';
import { IconButton } from '@/components/IconButton';
import { TunerWindow } from '@/features/tuner/components/TunerWindow';
import { usePracticeSetlists, type PracticeSetlist } from '@/features/practice/hooks/usePracticeSetlists';
import { useSettings, type PracticeWindowId } from '@/features/settings/SettingsContext';
import { SetlistModal } from '@/features/practice/components/SetlistModal';
import { useFolders } from '@/features/library/hooks/useFolders';
import { MidiUploader } from '@/features/midi/components/MidiUploader';
import { useMidiPlayer } from '@/features/midi/audio/useMidiPlayer';
import { MidiTransportPanel } from '@/features/midi/components/MidiTransportPanel';
import { MidiOffsetWizard } from '@/features/midi/components/MidiOffsetWizard';
import {
  computeAutoSync,
  computeSyncFromAnchors,
} from '@/features/midi/audio/syncAnchors';
import {
  DEFAULT_MIDI_PRACTICE_STATE,
  loadMidiPracticeState,
  saveMidiPracticeState,
  type MidiPracticeState,
} from '@/features/midi/audio/midiPracticeState';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

type WindowId =
  | 'transport' | 'song' | 'acordes' | 'tabs'
  | 'audio' | 'metronome' | 'detector'
  | 'autoscroll' | 'voice' | 'tuner' | 'midi';

interface WindowRect { x: number; y: number; w: number; h: number; }
type LayoutState = Record<WindowId, WindowRect>;
type ZOrderState = Record<WindowId, number>;

const LAYOUT_KEY = 'guitarapp-practice-layout-v2';
const ZORDER_KEY = 'guitarapp-practice-zorder-v1';
const WINDOW_IDS: WindowId[] = [
  'transport', 'song', 'acordes', 'tabs',
  'audio', 'metronome', 'detector',
  'autoscroll', 'voice', 'tuner',
  'midi',
];
const HEADER_H = 48;

const WINDOW_TOGGLES: Array<{
  id: PracticeWindowId; icon: string; tooltip: string; requiresTabs?: boolean;
}> = [
  { id: 'transport', icon: '⏯', tooltip: 'Transport' },
  { id: 'song', icon: '🎼', tooltip: 'Canción' },
  { id: 'acordes', icon: '🎸', tooltip: 'Acordes' },
  { id: 'tabs', icon: 'TAB', tooltip: 'Tablaturas', requiresTabs: true },
  { id: 'audio', icon: '🎤', tooltip: 'Audio y grabación' },
  { id: 'metronome', icon: '🥁', tooltip: 'Metrónomo / Tap' },
  { id: 'detector', icon: '🎯', tooltip: 'Detector' },
  { id: 'autoscroll', icon: '↕', tooltip: 'Auto-scroll' },
  { id: 'voice', icon: '🗣', tooltip: 'Voz' },
  { id: 'tuner', icon: '🎚', tooltip: 'Afinador' },
  { id: 'midi', icon: '📖', tooltip: 'MIDI' },
];

function formatMidiTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ── Layout por defecto del overlay de Ensayo ──────────────────────────
function defaultLayout(vw: number, vh: number): LayoutState {
  const PAD = 8;
  const GAP = 8;
  const bodyH = vh - HEADER_H;
  const usableW = Math.max(0, vw - PAD * 2 - GAP * 2);

  const minCol1W = 340;
  const minCol2W = 260;
  const minCol3W = 260;
  const minColsW = minCol1W + minCol2W + minCol3W;

  let col1W: number;
  let col2W: number;
  let col3W: number;
  if (usableW >= 1000) {
    col1W = Math.floor(usableW * 0.42);
    col2W = Math.floor(usableW * 0.29);
    col3W = usableW - col1W - col2W;
  } else if (usableW >= minColsW) {
    col1W = minCol1W;
    col2W = minCol2W;
    col3W = usableW - col1W - col2W;
  } else {
    const scale = usableW / minColsW;
    col1W = Math.max(180, Math.floor(minCol1W * scale));
    col2W = Math.max(160, Math.floor(minCol2W * scale));
    col3W = Math.max(0, usableW - col1W - col2W);
  }

  const x1 = PAD;
  const x2 = x1 + col1W + GAP;
  const x3 = x2 + col2W + GAP;
  const y0 = HEADER_H + PAD;

  const distribute = (available: number, ratios: number[], mins: number[]): number[] => {
    const minTotal = mins.reduce((a, b) => a + b, 0);
    if (available <= 0) return mins;
    if (available >= minTotal) {
      const parts = mins.map((m, i) => Math.max(m, Math.floor(available * ratios[i])));
      const total = parts.reduce((a, b) => a + b, 0);
      if (total > available) {
        const s = available / total;
        return parts.map((p) => Math.max(1, Math.floor(p * s)));
      }
      parts[parts.length - 1] += available - total;
      return parts;
    }
    const scale = available / minTotal;
    return mins.map((m) => Math.max(1, Math.floor(m * scale)));
  };

  const transportH = 90;
  const col1Avail = Math.max(0, bodyH - PAD * 2 - transportH - GAP * 3);
  const [songH, acordesH, tabsH] = distribute(
    col1Avail,
    [0.55, 0.30, 0.15],
    [180, 140, 100],
  );
  const acordesY = y0 + transportH + GAP + songH + GAP;
  const tabsY = acordesY + acordesH + GAP;

  const col2Avail = Math.max(0, bodyH - PAD * 2 - GAP * 3);
  const [audioH, metronomeH, detectorH, midiH] = distribute(
    col2Avail,
    [0.32, 0.24, 0.24, 0.20],
    [140, 120, 120, 100],
  );
  const metronomeY = y0 + audioH + GAP;
  const detectorY = metronomeY + metronomeH + GAP;
  const midiY = detectorY + detectorH + GAP;

  const col3Avail = Math.max(0, bodyH - PAD * 2 - GAP * 2);
  const [autoscrollH, voiceH, tunerH] = distribute(
    col3Avail,
    [0.28, 0.32, 0.40],
    [140, 150, 180],
  );
  const voiceY = y0 + autoscrollH + GAP;
  const tunerY = voiceY + voiceH + GAP;

  return {
    transport:  { x: x1, y: y0, w: col1W, h: transportH },
    song:       { x: x1, y: y0 + transportH + GAP, w: col1W, h: songH },
    acordes:    { x: x1, y: acordesY, w: col1W, h: acordesH },
    tabs:       { x: x1, y: tabsY, w: col1W, h: tabsH },
    audio:      { x: x2, y: y0, w: col2W, h: audioH },
    metronome:  { x: x2, y: metronomeY, w: col2W, h: metronomeH },
    detector:   { x: x2, y: detectorY, w: col2W, h: detectorH },
    autoscroll: { x: x3, y: y0, w: col3W, h: autoscrollH },
    voice:      { x: x3, y: voiceY, w: col3W, h: voiceH },
    tuner:      { x: x3, y: tunerY, w: col3W, h: tunerH },
    midi:       { x: x2, y: midiY, w: col2W, h: midiH },
  };
}

function loadLayout(): LayoutState | null {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LayoutState>;
    for (const id of WINDOW_IDS) {
      const r = parsed[id];
      if (!r || typeof r.x !== 'number' || typeof r.y !== 'number'
          || typeof r.w !== 'number' || typeof r.h !== 'number') return null;
    }
    return parsed as LayoutState;
  } catch { return null; }
}

function loadZOrder(): ZOrderState {
  try {
    const raw = localStorage.getItem(ZORDER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ZOrderState>;
      const result = {} as ZOrderState;
      let valid = true;
      WINDOW_IDS.forEach((id) => {
        const v = parsed[id];
        if (typeof v === 'number' && Number.isFinite(v)) result[id] = v;
        else valid = false;
      });
      if (valid) return result;
    }
  } catch { /* ignore */ }
  const initial = {} as ZOrderState;
  WINDOW_IDS.forEach((id, i) => { initial[id] = i + 1; });
  return initial;
}

function clampToViewport(rect: WindowRect, vw: number, vh: number): WindowRect {
  const w = Math.min(rect.w, vw - 16);
  const h = Math.min(rect.h, vh - HEADER_H - 16);
  return {
    w, h,
    x: Math.max(8, Math.min(vw - w - 8, rect.x)),
    y: Math.max(HEADER_H + 8, Math.min(vh - h - 8, rect.y)),
  };
}

interface PracticeWindowProps {
  id: WindowId;
  title: string;
  layout: LayoutState;
  z: number;
  onBringToFront: (id: WindowId) => void;
  onChange: (patch: Partial<WindowRect>) => void;
  headerActions?: ReactNode;
  children: ReactNode;
  minWidth?: number;
  minHeight?: number;
  bodyClassName?: string;
}

function PracticeWindow({
  id, title, layout, z, onBringToFront, onChange,
  headerActions, children, minWidth = 260, minHeight = 140, bodyClassName,
}: PracticeWindowProps) {
  const rect = layout[id];
  return (
    <Rnd
      bounds="parent"
      className="floating-window practice-window"
      position={{ x: rect.x, y: rect.y - HEADER_H }}
      size={{ width: rect.w, height: rect.h }}
      minWidth={minWidth}
      minHeight={minHeight}
      dragHandleClassName="window-drag-handle"
      cancel=".no-drag"
      style={{ zIndex: z }}
      onMouseDown={() => onBringToFront(id)}
      onDragStop={(_e, d) => onChange({ x: d.x, y: d.y + HEADER_H })}
      onResizeStop={(_e, _d, ref) => onChange({ w: ref.offsetWidth, h: ref.offsetHeight })}
    >
      <aside className="practice-window-inner">
        <header className="window-drag-handle practice-window-header">
          <strong><GripHorizontal size={14} aria-hidden="true" />{title}</strong>
          {headerActions && <div className="no-drag">{headerActions}</div>}
        </header>
        <div className={bodyClassName ?? 'practice-window-body'}>{children}</div>
      </aside>
    </Rnd>
  );
}

export function PracticePage() {
  const { setlists, songs, refreshSongs, createSetlist, updateSetlist, deleteSetlist } = usePracticeSetlists();
  const { folders } = useFolders();
  const [previewSearch, setPreviewSearch] = useState('');
  const [currentSongId, setCurrentSongId] = useState('');
  const [activeSetlist, setActiveSetlist] = useState<PracticeSetlist | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [newSetlistOpen, setNewSetlistOpen] = useState(false);
  const [editSetlist, setEditSetlist] = useState<PracticeSetlist | null>(null);

  const { practiceVisibility, setPracticeWindow } = useSettings();

  const currentSong = songs.find((s) => s.id === currentSongId) ?? null;
  const midiPlayer = useMidiPlayer(currentSong?.midiTrackId ?? null);
  // Ref espejo: los callbacks leen el player sin depender de él.
  const midiPlayerRef = useRef(midiPlayer);
  midiPlayerRef.current = midiPlayer;

  const [midiState, setMidiState] = useState<MidiPracticeState>(DEFAULT_MIDI_PRACTICE_STATE);

  const updateMidiState = useCallback((patch: Partial<MidiPracticeState>) => {
    setMidiState((prev) => {
      const next = { ...prev, ...patch };
      if (currentSongIdRef.current) {
        void saveMidiPracticeState(currentSongIdRef.current, next);
      }
      return next;
    });
  }, []);

  // Cargar estado al cambiar de canción (reset → load)
  useEffect(() => {
    if (!currentSongId) {
      setMidiState(DEFAULT_MIDI_PRACTICE_STATE);
      return;
    }
    setMidiState(DEFAULT_MIDI_PRACTICE_STATE);
    let cancelled = false;
    loadMidiPracticeState(currentSongId).then((s) => {
      if (!cancelled) setMidiState(s);
    });
    return () => { cancelled = true; };
  }, [currentSongId]);

  // Aplicar tempoScale al player cuando cambia (fuente de verdad = midiState)
  const setMidiTempoScale = midiPlayer.setTempoScale;
  useEffect(() => {
    if (!midiPlayer.isLoaded) return;
    if (Math.abs(midiPlayer.tempoScale - midiState.tempoScale) < 0.001) return;
    setMidiTempoScale(midiState.tempoScale);
  }, [midiPlayer.isLoaded, midiPlayer.tempoScale, midiState.tempoScale, setMidiTempoScale]);


  // M4: cuando MidiTrackList persiste cambios, forzamos re-mount de
  // MidiUploader (para que useMidiTrack vuelva a leer de Dexie) y, si
  // el hook del player expone reload/refresh, lo llamamos.
  const [midiRefresh, setMidiRefresh] = useState(0);
  const [offsetWizardOpen, setOffsetWizardOpen] = useState(false);
  const handleTracksChange = useCallback(() => {
    const p = midiPlayerRef.current as unknown as {
      reload?: () => void;
      refresh?: () => void;
      reschedule?: () => void;
    };
    if (typeof p.reload === 'function') p.reload();
    else if (typeof p.refresh === 'function') p.refresh();
    else if (typeof p.reschedule === 'function') p.reschedule();
    setMidiRefresh((n) => n + 1);
  }, []);

  const microphone = useMicrophone();
  const recorder = useAudioRecorder(microphone.stream);
  const [bpm, setBpm] = useState(120);
  const [metronomePlaying, setMetronomePlaying] = useState(false);
  const [metronomeMuted, setMetronomeMuted] = useState(false);
  const [manualAutoScroll, setManualAutoScroll] = useState(false);
  const [manualScrollSpeed, setManualScrollSpeed] = useState(30);
  const [syncScrollWithBpm, setSyncScrollWithBpm] = useState(false);
  const [detectorOverrides, setDetectorOverrides] = useState({
    minConfidence: 0.22, fundamentalMaxMidi: 64, harmonicWeight: 0.42,
  });
  const [voiceCommandsEnabled, setVoiceCommandsEnabled] = useState(false);
  const [karaokeMode, setKaraokeMode] = useState(false);
  const [sungWords, setSungWords] = useState<string[]>([]);
  const karaokeCandidateRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);

  // ── B2: BPM auto-guardado ────────────────────────────────────────────
  const bpmSaveTimerRef = useRef<number | null>(null);
  const pendingBpmSaveRef = useRef<{ songId: string; bpm: number } | null>(null);
  const currentSongIdRef = useRef(currentSongId);
  currentSongIdRef.current = currentSongId;

  const saveBpmToSong = useCallback(async (songId: string, newBpm: number) => {
    try {
      const song = await db.songs.get(songId);
      if (!song) return;
      if (song.bpm === newBpm) return;
      await db.songs.put({
        ...song,
        bpm: newBpm,
        updatedAt: Date.now(),
        syncState: 'dirty',
      });
      await refreshSongs();
    } catch (err) {
      console.error('No se pudo guardar el BPM en la canción', err);
    }
  }, [refreshSongs]);

  const flushPendingBpmSave = useCallback(async () => {
    if (bpmSaveTimerRef.current) {
      window.clearTimeout(bpmSaveTimerRef.current);
      bpmSaveTimerRef.current = null;
    }
    const pending = pendingBpmSaveRef.current;
    pendingBpmSaveRef.current = null;
    if (pending) {
      await saveBpmToSong(pending.songId, pending.bpm);
    }
  }, [saveBpmToSong]);

  const updateBpm = useCallback((nextBpm: number) => {
    const safe = Math.min(240, Math.max(40, nextBpm));
    setBpm(safe);
    if (!currentSongIdRef.current) return;
    pendingBpmSaveRef.current = { songId: currentSongIdRef.current, bpm: safe };
    if (bpmSaveTimerRef.current) window.clearTimeout(bpmSaveTimerRef.current);
    bpmSaveTimerRef.current = window.setTimeout(() => {
      const pending = pendingBpmSaveRef.current;
      pendingBpmSaveRef.current = null;
      bpmSaveTimerRef.current = null;
      if (pending) void saveBpmToSong(pending.songId, pending.bpm);
    }, 400);
  }, [saveBpmToSong]);

  useEffect(() => () => { void flushPendingBpmSave(); }, [flushPendingBpmSave]);

  const [zOrder, setZOrder] = useState<ZOrderState>(loadZOrder);
  const zCounterRef = useRef(Math.max(...Object.values(loadZOrder()), WINDOW_IDS.length) + 1);
  const bringToFront = useCallback((id: WindowId) => {
    zCounterRef.current += 1;
    setZOrder((prev) => ({ ...prev, [id]: zCounterRef.current }));
  }, []);
  useEffect(() => {
    try { localStorage.setItem(ZORDER_KEY, JSON.stringify(zOrder)); } catch { /* ignore */ }
  }, [zOrder]);

  type TransportState = 'idle' | 'counting' | 'playing' | 'paused';
  const [transport, setTransport] = useState<TransportState>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const transportRef = useRef<TransportState>('idle');
  useEffect(() => { transportRef.current = transport; }, [transport]);

  const expectedChords = useMemo(() => (currentSong ? flattenChords(currentSong) : []), [currentSong]);

  // Detector: activo mientras hay micro (aunque esté en pausa) para que el
  // panel de Detector siga mostrando info útil.
  const detection = useChordDetector(
    microphone.analyser,
    fullscreen && microphone.isCapturing,
    'guitar',
    detectorOverrides,
  );

  const detectedNoteNames = useMemo(() => {
    const maxChroma = Math.max(...detection.chroma, 0);
    if (maxChroma <= 0) return [];
    return detection.chroma
      .map((value, index) => ({ note: NOTE_NAMES[index], value }))
      .filter((item) => item.value >= maxChroma * 0.58)
      .sort((a, b) => b.value - a.value)
      .slice(0, 4)
      .map((item) => item.note);
  }, [detection.chroma]);

  // Sync: SOLO mientras se está reproduciendo (no en pausa / idle).
  const sync = useSongSync(
    expectedChords,
    detection.detectedChord,
    detection.confidence,
    fullscreen && microphone.isCapturing && transport === 'playing',
    detectedNoteNames,
  );

  const {
    activeSectionIndex, activeLineIndex, activeChordIndex, lastMatchedChord,
    songEnded, advanceManual, retreatManual, restart,
  } = sync;

  // Tiempo visual = tiempo real MIDI - offset (compensa latencia de salida).

  // Se usa para acordes, scroll y compases mostrados. El audio NO se toca.
  const visualTime = useMemo(() => {
    if (!midiPlayer.isLoaded) return 0;
    const t = midiPlayer.currentTime - midiState.offsetMs / 1000;
    return Math.max(0, Math.min(midiPlayer.duration || 0, t));
  }, [midiPlayer.isLoaded, midiPlayer.currentTime, midiPlayer.duration, midiState.offsetMs]);

  // M5: mapa índice global → (section, line, chordInLine).
  // Asume que `flattenChords` produce los acordes en el orden natural
  // section → line → chord (lo estándar). Si no fuese así, sustituye este
  // memo por la lógica de tu `flattenChords`.
  const chordMap = useMemo(() => {
    type Slot = { sectionIndex: number; lineIndex: number; chordIndexInLine: number };
    const out: Slot[] = [];
    if (!currentSong) return out;
    currentSong.sections.forEach((section, sIdx) => {
      section.lines.forEach((line, lIdx) => {
        line.chords.forEach((_chord, cIdx) => {
          out.push({ sectionIndex: sIdx, lineIndex: lIdx, chordIndexInLine: cIdx });
        });
      });
    });
    return out;
  }, [currentSong]);

  const sectionStartChord = useMemo(() => {
    if (!currentSong) return [] as Array<{ sectionIndex: number; label: string; chordIndex: number }>;
    const firstBySection = new Map<number, number>();
    chordMap.forEach((slot, idx) => {
      if (!firstBySection.has(slot.sectionIndex)) {
        firstBySection.set(slot.sectionIndex, idx);
      }
    });
    return currentSong.sections
      .map((s, idx) => ({
        sectionIndex: idx,
        label: s.label,
        chordIndex: firstBySection.get(idx) ?? -1,
      }))
      .filter((s) => s.chordIndex >= 0);
  }, [currentSong, chordMap]);

  // M5: sincronización con MIDI a partir de currentTime / duration.
  // Si en el futuro añades timestamps por acorde en el parser MIDI,
  // sustituye este cálculo por la lectura de esos timestamps.
  const midiSync = useMemo(() => {
    if (!midiPlayer.isLoaded || !midiPlayer.duration || expectedChords.length === 0) {
      return null;
    }
    if (transport === 'idle' && visualTime <= 0) return null;

    if (midiState.syncMode === 'manual') {
      const manual = computeSyncFromAnchors(
        visualTime,
        midiPlayer.duration,
        expectedChords.length,
        midiState.anchors,
      );
      if (manual) return manual;
    }

    return computeAutoSync(
      visualTime,
      midiPlayer.duration,
      expectedChords.length,
      midiPlayer.markers,
      sectionStartChord,
    );
  }, [
    midiPlayer.isLoaded,
    midiPlayer.duration,
    midiPlayer.markers,
    visualTime,
    expectedChords.length,
    transport,
    midiState.syncMode,
    midiState.anchors,
    sectionStartChord,
  ]);
  // M5: "efectivo" — MIDI manda si está sincronizado, si no cae a sync.
  const effectiveChordIndex = midiSync?.index ?? activeChordIndex;
  const effectiveSectionIndex = useMemo(() => {
    if (!midiSync) return activeSectionIndex;
    return chordMap[midiSync.index]?.sectionIndex ?? activeSectionIndex;
  }, [midiSync, chordMap, activeSectionIndex]);
  const effectiveLineIndex = useMemo(() => {
    if (!midiSync) return activeLineIndex;
    return chordMap[midiSync.index]?.lineIndex ?? activeLineIndex;
  }, [midiSync, chordMap, activeLineIndex]);
  const effectiveChordInLine = useMemo(() => {
    if (!midiSync) return -1;
    return chordMap[midiSync.index]?.chordIndexInLine ?? -1;
  }, [midiSync, chordMap]);

  const handleAddAnchorHere = useCallback(() => {
    if (!midiPlayer.isLoaded || expectedChords.length === 0) return;
    const duration = midiPlayer.duration || 0;
    const t = Math.max(0, Math.min(duration, visualTime));
    const chordIndex = Math.max(
      0,
      Math.min(expectedChords.length - 1, effectiveChordIndex),
    );
    const next = [
      ...midiState.anchors.filter((a) => Math.abs(a.t - t) > 0.15),
      { t, chordIndex },
    ].sort((a, b) => a.t - b.t);
    updateMidiState({ anchors: next });
  }, [
    midiPlayer.isLoaded,
    midiPlayer.duration,
    visualTime,
    expectedChords.length,
    effectiveChordIndex,
    midiState.anchors,
    updateMidiState,
  ]);

  const handleClearAnchors = useCallback(() => {
    updateMidiState({ anchors: [] });
  }, [updateMidiState]);

  const handleSyncModeChange = useCallback(
    (mode: 'auto' | 'manual') => updateMidiState({ syncMode: mode }),
    [updateMidiState],
  );

  const handleTempoScaleChange = useCallback(
    (scale: number) => {
      const safe = Math.max(0.25, Math.min(4, scale));
      midiPlayer.setTempoScale(safe);
      updateMidiState({ tempoScale: safe });
    },
    [midiPlayer, updateMidiState],
  );

  const handleOffsetChange = useCallback(
    (ms: number) => {
      const safe = Math.max(-2000, Math.min(2000, ms));
      updateMidiState({ offsetMs: safe });
    },
    [updateMidiState],
  );

  const songChords = useMemo(
    () => Array.from(new Set(expectedChords.map((c) => c.chord))),
    [expectedChords],
  );
  const hasTabs = useMemo(
    () => currentSong?.sections.some((s) => s.lines.some((l) => l.tab.length > 0)) ?? false,
    [currentSong],
  );

  const voiceHandleRef = useRef<(phrase: string) => void>(() => {});
  const handleFinalPhrase = useCallback((phrase: string) => voiceHandleRef.current(phrase), []);
  const voice = useVoiceSync({ onFinalPhrase: handleFinalPhrase });
  const { transcript, isListening, startListening, stopListening } = voice;

  useEffect(() => {
    voiceHandleRef.current = (phrase: string) => {
      if (!voiceCommandsEnabled || !phrase) return;
      const p = phrase.toLowerCase().trim();
      if (/\b(play|iniciar|empezar|comenzar|vamos)\b/.test(p)) handlePlayRef.current();
      else if (/\b(stop|para|parar|detener|alto)\b/.test(p)) handlePauseRef.current();
      else if (/\b(reiniciar|restart|principio|reset)\b/.test(p)) handleRestartRef.current();
    };
  }, [voiceCommandsEnabled]);

  useEffect(() => {
    const shouldListen = karaokeMode || voiceCommandsEnabled;
    if (shouldListen && !isListening) startListening();
    else if (!shouldListen && isListening) stopListening();
  }, [karaokeMode, voiceCommandsEnabled, isListening, startListening, stopListening]);

  useEffect(() => {
    if (!karaokeMode || !currentSong || !transcript) {
      setSungWords([]);
      karaokeCandidateRef.current = 0;
      return;
    }
    const activeSection = currentSong.sections[effectiveSectionIndex];
    const activeLine = activeSection?.lines[effectiveLineIndex];
    if (!activeLine?.text) return;
    const lineWords = normalizeLyricText(activeLine.text).split(' ').filter(Boolean);
    const transcriptWords = normalizeLyricText(transcript).split(' ').filter(Boolean);
    const matched = lineWords.filter((w) => transcriptWords.includes(w));
    setSungWords(Array.from(new Set(matched)));
    const normalized = normalizeLyricText(activeLine.text);
    const ratio = lineWords.length === 0 ? 0 : matched.length / lineWords.length;
    const present = transcriptWords.join(' ').includes(normalized);
    if (present || ratio >= 0.8) {
      const now = performance.now();
      if (karaokeCandidateRef.current === 0) karaokeCandidateRef.current = now;
      if (now - karaokeCandidateRef.current >= 350) {
        karaokeCandidateRef.current = 0;
        advanceManual();
      }
    } else karaokeCandidateRef.current = 0;
  }, [karaokeMode, currentSong, transcript, effectiveSectionIndex, effectiveLineIndex, advanceManual]);

  const [layout, setLayout] = useState<LayoutState>(() =>
    loadLayout() ?? defaultLayout(window.innerWidth, window.innerHeight));
  const updateRect = useCallback((id: WindowId, patch: Partial<WindowRect>) => {
    setLayout((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }));
  }, []);
  useEffect(() => {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ }
  }, [layout]);

  useEffect(() => {
    if (!fullscreen) return;
    const onResize = () => {
      setLayout((cur) => {
        const next: LayoutState = { ...cur };
        for (const id of WINDOW_IDS) next[id] = clampToViewport(cur[id], window.innerWidth, window.innerHeight);
        return next;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fullscreen]);

  const resetLayout = () => {
    try { localStorage.removeItem(LAYOUT_KEY); localStorage.removeItem(ZORDER_KEY); } catch { /* ignore */ }
    setLayout(defaultLayout(window.innerWidth, window.innerHeight));
    const initial = {} as ZOrderState;
    WINDOW_IDS.forEach((id, i) => { initial[id] = i + 1; });
    setZOrder(initial);
    zCounterRef.current = WINDOW_IDS.length + 1;
  };

  const lineRefsMap = useRef<Map<string, HTMLElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollAccumulatorRef = useRef(0);

  // ── M6: auto-scroll guiado por MIDI ────────────────────────────────────
  // 1) Si hay MIDI sonando, scrollTop se deriva de currentTime / duration.
  // 2) Si no, cae al rAF / BPM clásico.
  useEffect(() => {
    if (!fullscreen || !manualAutoScroll) return;
    if (!(midiPlayer.isLoaded && transport === 'playing' && midiPlayer.duration > 0)) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const ratio = Math.min(1, Math.max(0, visualTime / midiPlayer.duration));
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    container.scrollTop = ratio * maxScroll;
  }, [
    fullscreen, manualAutoScroll,
    midiPlayer.isLoaded, visualTime, midiPlayer.duration, transport,
  ]);

  // Auto-scroll clásico (rAF + BPM). Se desactiva si MIDI está mandando.
  useEffect(() => {
    if (!fullscreen || !manualAutoScroll) return;
    if (midiPlayer.isLoaded && transport === 'playing') return;
    if (syncScrollWithBpm) {
      const safeBpm = Math.min(240, Math.max(40, bpm));
      const interval = window.setInterval(() => advanceManual(), (60000 / safeBpm) * 4);
      return () => window.clearInterval(interval);
    }
    let frameId = 0;
    let previous = performance.now();
    scrollAccumulatorRef.current = 0;
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - previous) / 1000));
      previous = now;
      scrollAccumulatorRef.current += manualScrollSpeed * dt;
      const whole = Math.trunc(scrollAccumulatorRef.current);
      if (whole !== 0) {
        scrollAccumulatorRef.current -= whole;
        const container = scrollContainerRef.current;
        if (container) container.scrollTop += whole;
      }
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [
    fullscreen, manualAutoScroll, manualScrollSpeed, syncScrollWithBpm, bpm,
    advanceManual, midiPlayer.isLoaded, transport,
  ]);

  // Scroll a la línea activa (detection o MIDI).
  useEffect(() => {
    if (!fullscreen || !currentSong) return;
    const el = lineRefsMap.current.get(`${effectiveSectionIndex}-${effectiveLineIndex}`);
    const container = scrollContainerRef.current;
    if (el && container) {
      const top = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
      container.scrollTo({ top, behavior: 'smooth' });
    }
  }, [fullscreen, currentSong, effectiveSectionIndex, effectiveLineIndex]);

  const handlePlay = useCallback(() => {
    if (transportRef.current === 'playing' || transportRef.current === 'counting') return;
    if (transportRef.current === 'paused') {
      setMetronomePlaying(true);
      setManualAutoScroll(true);
      setTransport('playing');
      if (midiPlayerRef.current.isLoaded) void midiPlayerRef.current.play();
      return;
    }
    restart();
    setTransport('counting');
    setCountdown(3);
    let c = 3;
    countdownRef.current = window.setInterval(() => {
      c -= 1;
      if (c > 0) setCountdown(c);
      else {
        if (countdownRef.current !== null) { window.clearInterval(countdownRef.current); countdownRef.current = null; }
        setCountdown(null);
        setTransport('playing');
        setMetronomePlaying(true);
        setManualAutoScroll(true);
        if (!microphone.isCapturing) void microphone.startCapture();
        if (midiPlayerRef.current.isLoaded) void midiPlayerRef.current.play();
      }
    }, 800);
  }, [restart, microphone]);

  const handleRestart = useCallback(() => {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
    setMetronomePlaying(false);
    setManualAutoScroll(false);
    setTransport('idle');
    restart();
    if (midiPlayerRef.current.isLoaded) midiPlayerRef.current.stop();
    window.setTimeout(() => handlePlayRef.current(), 60);
  }, [restart]);

  const handlePause = useCallback(() => {
    const current = transportRef.current;
    if (current === 'counting') {
      if (countdownRef.current !== null) {
        window.clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
      setCountdown(null);
      setTransport('idle');
      return;
    }
    if (current === 'playing') {
      setTransport('paused');
      setMetronomePlaying(false);
      setManualAutoScroll(false);
      if (midiPlayerRef.current.isLoaded) {
        // ⚠️ Requiere `pause()` en useMidiPlayer.
        midiPlayerRef.current.pause();
      }
    }
  }, []);

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) taps.length = 0;
    taps.push(now);
    if (taps.length > 1) {
      const recent = taps.slice(-5);
      const intervals = recent.slice(1).map((time, index) => time - recent[index]);
      const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
      if (average > 250 && average < 1500) {
        updateBpm(Math.round(60000 / average));
      }
    }
    if (taps.length > 5) tapTimesRef.current = taps.slice(-5);
  }, [updateBpm]);

  const navigateSong = useCallback(async (direction: 1 | -1) => {
    if (midiPlayerRef.current.isLoaded) midiPlayerRef.current.stop();
    await flushPendingBpmSave();
    const pool = activeSetlist
      ? activeSetlist.songIds.filter((id) => songs.some((s) => s.id === id))
      : songs.map((s) => s.id);
    if (pool.length === 0) return;
    const idx = pool.indexOf(currentSongId);
    if (idx < 0) return;
    const nextId = pool[(idx + direction + pool.length) % pool.length];
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
    setMetronomePlaying(false);
    setManualAutoScroll(false);
    setTransport('idle');
    restart();
    setCurrentSongId(nextId);
    const next = await db.songs.get(nextId);
    if (next?.bpm) setBpm(Math.min(240, Math.max(40, next.bpm)));
  }, [activeSetlist, songs, currentSongId, restart, flushPendingBpmSave]);

  const handlePlayRef = useRef<() => void>(() => {});
  const handlePauseRef = useRef<() => void>(() => {});
  const handleRestartRef = useRef<() => void>(() => {});
  useEffect(() => {
    handlePlayRef.current = handlePlay;
    handlePauseRef.current = handlePause;
    handleRestartRef.current = handleRestart;
  });

  const closeOverlayRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeOverlayRef.current(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); advanceManual(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); retreatManual(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, advanceManual, retreatManual]);

  useEffect(() => {
    if (songEnded && transportRef.current === 'playing') {
      setTransport('idle');
      setMetronomePlaying(false);
      setManualAutoScroll(false);
    }
  }, [songEnded]);

  const openSong = async (id: string, setlist: PracticeSetlist | null) => {
    if (midiPlayerRef.current.isLoaded) midiPlayerRef.current.stop();
    await flushPendingBpmSave();
    if (microphone.isCapturing) {
      if (recorder.isRecording) recorder.stopRecording();
      microphone.stopCapture();
    }
    setActiveSetlist(setlist);
    setCurrentSongId(id);
    setTransport('idle');
    const song = await db.songs.get(id);
    if (song?.bpm) setBpm(Math.min(240, Math.max(40, song.bpm)));
    setFullscreen(true);
  };

  const closeOverlay = () => {
    if (midiPlayerRef.current.isLoaded) midiPlayerRef.current.stop();
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
    setFullscreen(false);
    setManualAutoScroll(false);
    setMetronomePlaying(false);
    setTransport('idle');
    restart();
    if (recorder.isRecording) recorder.stopRecording();
    if (microphone.isCapturing) microphone.stopCapture();
    void flushPendingBpmSave();
  };

  closeOverlayRef.current = closeOverlay;

  const handleCaptureToggle = () => {
    if (microphone.isCapturing) {
      if (recorder.isRecording) recorder.stopRecording();
      microphone.stopCapture();
      return;
    }
    void microphone.startCapture();
  };

  const filteredSongsForPreview = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter((s) =>
      `${s.title} ${s.artist ?? ''} ${s.key ?? ''}`.toLowerCase().includes(q),
    );
  }, [songs, previewSearch]);

  if (!fullscreen) {
    return (
      <section className="page practice-page">
        <p className="eyebrow">Preparación</p>
        <h1>Modo Ensayo</h1>
        <p className="practice-muted">Elige una canción o una lista de ensayo para abrir el espacio.</p>

        <section className="practice-setlists">
          <header className="practice-setlists-header">
            <h2>Listas de ensayo</h2>
            <button type="button" onClick={() => setNewSetlistOpen(true)}>＋ Nueva lista</button>
          </header>
          {setlists.length === 0 && (
            <p className="practice-muted">Aún no hay listas. Crea una para ensayar en secuencia.</p>
          )}
          {setlists.map((sl) => (
            <article key={sl.id} className="practice-setlist">
              <header className="practice-setlist-header">
                <strong>{sl.name}</strong>
                <span>{sl.songIds.length} canciones</span>
                <button type="button" onClick={() => setEditSetlist(sl)}>✎</button>
                <button type="button" onClick={() => deleteSetlist(sl.id)}>✕</button>
              </header>
              <div className="practice-setlist-songs">
                {sl.songIds.length === 0 && <p className="practice-muted">Vacía. Edítala para añadir canciones.</p>}
                {sl.songIds.map((sid) => {
                  const song = songs.find((s) => s.id === sid);
                  if (!song) return null;
                  return (
                    <button key={sid} type="button" className="song-card" onClick={() => void openSong(sid, sl)}>
                      <strong>{song.title}</strong>
                      <span>{song.artist || '—'} · Tono {song.key || '—'} · {song.bpm ?? 120} BPM</span>
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </section>

        <section className="practice-songs">
          <h2>Canciones</h2>
          <div className="practice-search">
            <input
              type="search"
              value={previewSearch}
              onChange={(e) => setPreviewSearch(e.target.value)}
              placeholder="Buscar por título, artista o tono…"
              aria-label="Buscar canciones"
            />
          </div>
          <div className="song-list">
            {filteredSongsForPreview.length === 0 && (
              <div className="empty-state">
                <strong>{songs.length === 0 ? 'Sin canciones' : 'Sin resultados'}</strong>
                <span>{songs.length === 0 ? 'Importa desde la biblioteca.' : 'Prueba con otro término.'}</span>
              </div>
            )}
            {filteredSongsForPreview.map((s) => (
              <button key={s.id} type="button" className="song-card" onClick={() => void openSong(s.id, null)}>
                <strong>{s.title}</strong>
                <span>{s.artist || '—'} · Tono {s.key || '—'} · {s.bpm ?? 120} BPM</span>
              </button>
            ))}
          </div>
        </section>

        {newSetlistOpen && (
          <SetlistModal
            songs={songs}
            folders={folders}
            onClose={() => setNewSetlistOpen(false)}
            onSave={(name, ids) => { createSetlist(name, ids); setNewSetlistOpen(false); }}
          />
        )}
        {editSetlist && (
          <SetlistModal
            songs={songs}
            folders={folders}
            initial={editSetlist}
            onClose={() => setEditSetlist(null)}
            onSave={(name, ids) => { updateSetlist(editSetlist.id, name, ids); setEditSetlist(null); }}
          />
        )}
      </section>
    );
  }

  return (
    <div className="practice-overlay" role="dialog" aria-label="Espacio de ensayo">
      <header className="practice-overlay-header">
        <strong>{currentSong?.title ?? 'Modo Ensayo'}</strong>
        <span>{currentSong?.artist || '—'} · Tono {currentSong?.key || '—'} · {bpm} BPM</span>
        {activeSetlist && <span className="practice-setlist-chip">Lista: {activeSetlist.name}</span>}

        <div className="practice-window-toggles no-drag" role="toolbar" aria-label="Ventanas de ensayo">
          {WINDOW_TOGGLES
            .filter((t) => !t.requiresTabs || hasTabs)
            .map((t) => {
              const visible = practiceVisibility[t.id];
              return (
                <IconButton
                  key={t.id}
                  icon={t.icon}
                  tooltip={`${visible ? 'Ocultar' : 'Mostrar'} ${t.tooltip}`}
                  pressed={visible}
                  variant={visible ? 'active' : 'default'}
                  onClick={() => setPracticeWindow(t.id, !visible)}
                />
              );
            })}
        </div>

        <div className="practice-overlay-actions no-drag">
          <IconButton
            icon="⚙️"
            tooltip="Configuración de Ensayo (letra, ventanas…)"
            onClick={() => window.dispatchEvent(new CustomEvent('open-settings'))}
          />
          <IconButton icon="↺" tooltip="Restablecer layout y z-order" onClick={resetLayout} />
          <IconButton icon="⇄" tooltip="Cambiar canción" onClick={closeOverlay} />
          <IconButton icon="✕" tooltip="Salir (ESC)" onClick={closeOverlay} />
        </div>
      </header>

      <div className="practice-overlay-body">

        {/* TRANSPORT */}
        {practiceVisibility.transport && (
          <PracticeWindow
            id="transport"
            title="Transport"
            layout={layout}
            z={zOrder.transport}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('transport', patch)}
            minWidth={300}
            minHeight={80}
            bodyClassName="practice-window-body practice-transport"
            headerActions={
              <span className="practice-transport-state">
                {transport === 'counting' && `Cuenta atrás ${countdown ?? ''}`}
                {transport === 'playing' && '▶ Reproduciendo'}
                {transport === 'paused' && '⏸ Pausa'}
                {transport === 'idle' && 'Listo'}
                {midiPlayer.isLoaded && (
                  <>
                    {' · '}
                    {formatMidiTime(midiPlayer.currentTime)}
                    {' / '}
                    {formatMidiTime(midiPlayer.duration)}
                  </>
                )}
              </span>
            }
          >
            {transport === 'idle' && (
              <button type="button" onClick={handlePlay} className="practice-primary">▶ Play</button>
            )}
            {transport === 'counting' && (
              <button type="button" onClick={handlePause}>✕ Cancelar</button>
            )}
            {transport === 'playing' && (
              <>
                <button type="button" onClick={handlePause}>⏸ Pause</button>
                <button type="button" onClick={handleRestart}>↻ Restart</button>
              </>
            )}
            {transport === 'paused' && (
              <>
                <button type="button" onClick={handlePlay} className="practice-primary">▶ Resume</button>
                <button type="button" onClick={handleRestart}>↻ Restart</button>
              </>
            )}
            <button type="button" onClick={() => void navigateSong(-1)} title="Canción anterior">⏮</button>
            <button type="button" onClick={() => void navigateSong(1)} title="Canción siguiente">⏭</button>
            {countdown !== null && <span className="transport-countdown">{countdown}</span>}
          </PracticeWindow>
        )}

        {practiceVisibility.midi && currentSong && (
          <PracticeWindow
            id="midi"
            title="MIDI backing track"
            layout={layout}
            z={zOrder.midi}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('midi', patch)}
            minWidth={280}
            minHeight={140}
          >
            {/* M4: key fuerza re-mount de MidiUploader al cambiar pistas */}
            {/* M4: key fuerza re-mount de MidiUploader al cambiar pistas */}
            <MidiTransportPanel
              midiPlayer={midiPlayer}
              songId={currentSong.id}
              songBpm={bpm}
              onSongBpmChange={updateBpm}
              totalChords={expectedChords.length}
              currentChordIndex={effectiveChordIndex}
              chordLabels={expectedChords.map((c) => c.chord)}
              syncMode={midiState.syncMode}
              onSyncModeChange={handleSyncModeChange}
              anchors={midiState.anchors}
              onAnchorsChange={(next) => updateMidiState({ anchors: next })}
              onAddAnchorHere={handleAddAnchorHere}
              onClearAnchors={handleClearAnchors}
              tempoScale={midiState.tempoScale}
              onTempoScaleChange={handleTempoScaleChange}
              offsetMs={midiState.offsetMs}
              onOffsetChange={handleOffsetChange}
              onOpenOffsetWizard={() => setOffsetWizardOpen(true)}
            />
            <MidiUploader
              key={`${currentSong.id}-${midiRefresh}`}
              songId={currentSong.id}
              onTracksChange={handleTracksChange}
            />
          </PracticeWindow>
        )}

        {/* M-Offset: wizard de calibración (portal a body) */}
        {offsetWizardOpen && (
          <MidiOffsetWizard
            currentOffsetMs={midiState.offsetMs}
            onApply={handleOffsetChange}
            onClose={() => setOffsetWizardOpen(false)}
            micAnalyser={microphone.analyser}
            micCapturing={microphone.isCapturing}
            onRequestMic={() => microphone.startCapture()}
            isPlaying={midiPlayer.isPlaying}
            onPause={midiPlayer.pause}
          />
        )}

        {/* CANCIÓN */}
        {practiceVisibility.song && (
          <PracticeWindow
            id="song"
            title="Canción"
            layout={layout}
            z={zOrder.song}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('song', patch)}
            minWidth={320}
            minHeight={220}
            bodyClassName="practice-song-lyrics"
            headerActions={
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" onClick={() => setPracticeWindow('acordes', true)}>Acordes</button>
                {hasTabs && <button type="button" onClick={() => setPracticeWindow('tabs', true)}>Tabs</button>}
              </div>
            }
          >
            <div ref={scrollContainerRef} style={{ overflow: 'auto', height: '100%' }}>
              {currentSong ? (
                currentSong.sections.map((section, sIdx) => (
                  <section key={`${section.label}-${sIdx}`}>
                    <h4>{section.label}</h4>
                    {section.lines.map((line, lIdx) => line.tab.length > 0 ? null : (
                      <div
                        key={`${sIdx}-${lIdx}`}
                        className={sIdx === effectiveSectionIndex && lIdx === effectiveLineIndex ? 'lyric-line-active' : 'lyric-line'}
                        ref={(el) => {
                          const key = `${sIdx}-${lIdx}`;
                          if (el) lineRefsMap.current.set(key, el);
                          else lineRefsMap.current.delete(key);
                        }}
                      >
                        <ChordLine
                          line={line}
                          isActive={sIdx === effectiveSectionIndex && lIdx === effectiveLineIndex}
                          matchedChord={lastMatchedChord}
                          sungWords={sungWords}
                          activeChordIndex={
                            sIdx === effectiveSectionIndex && lIdx === effectiveLineIndex
                              ? effectiveChordInLine
                              : -1
                          }
                          chordProgress={
                            sIdx === effectiveSectionIndex && lIdx === effectiveLineIndex
                              ? (midiSync?.progress ?? undefined)
                              : undefined
                          }
                        />
                      </div>
                    ))}
                  </section>
                ))
              ) : (
                <p className="practice-muted">Selecciona una canción.</p>
              )}
              {songEnded && (
                <div className="practice-end-card">
                  <strong>Canción terminada</strong>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                    <button type="button" onClick={handleRestart}>↻ Reiniciar</button>
                    {activeSetlist && <button type="button" onClick={() => void navigateSong(1)}>⏭ Siguiente</button>}
                  </div>
                </div>
              )}
            </div>
          </PracticeWindow>
        )}

        {/* ACORDES */}
        {practiceVisibility.acordes && (
          <PracticeWindow
            id="acordes"
            title="Acordes"
            layout={layout}
            z={zOrder.acordes}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('acordes', patch)}
            minWidth={260}
            minHeight={160}
            bodyClassName="practice-acordes-body"
            headerActions={
              <IconButton icon="✕" tooltip="Cerrar acordes" onClick={() => setPracticeWindow('acordes', false)} />
            }
          >
            <ChordBank
              chords={songChords}
              selectedChord={null}
              activeChord={expectedChords[effectiveChordIndex]?.chord ?? null}
              title=""
              dragHandle={false}
              minimized={false}
            />
          </PracticeWindow>
        )}

        {/* TABS */}
        {practiceVisibility.tabs && hasTabs && (
          <PracticeWindow
            id="tabs"
            title="Tablaturas"
            layout={layout}
            z={zOrder.tabs}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('tabs', patch)}
            minWidth={260}
            minHeight={120}
            headerActions={
              <IconButton icon="✕" tooltip="Cerrar tablaturas" onClick={() => setPracticeWindow('tabs', false)} />
            }
          >
            {currentSong?.sections.filter((s) => s.lines.some((l) => l.tab.length > 0)).map((section, i) => (
              <section key={i}>
                <h4>{section.label}</h4>
                {section.lines.filter((l) => l.tab.length > 0).map((line, j) => (
                  <pre key={j} className="tab-block">{line.tab.join('\n')}</pre>
                ))}
              </section>
            ))}
          </PracticeWindow>
        )}

        {/* AUDIO */}
        {practiceVisibility.audio && (
          <PracticeWindow
            id="audio"
            title="Audio y grabación"
            layout={layout}
            z={zOrder.audio}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('audio', patch)}
            minWidth={280}
            minHeight={200}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" onClick={handleCaptureToggle} className={microphone.isCapturing ? 'practice-primary' : ''}>
                {microphone.isCapturing ? '⏹ Stop mic' : '🎤 Start mic'}
              </button>
              <button
                type="button"
                className={recorder.isRecording ? 'record-button recording' : 'record-button'}
                onClick={() => recorder.isRecording ? recorder.stopRecording() : recorder.startRecording()}
                disabled={!microphone.stream}
              >
                {recorder.isRecording ? '■ Stop recording' : '● Record'}
              </button>
            </div>
            {microphone.error && <p className="practice-error">{microphone.error}</p>}
            {recorder.error && <p className="practice-error">{recorder.error}</p>}
            {microphone.isCapturing && microphone.analyser && (
              <>
                <div className="capture-status"><span />Micrófono activo</div>
                <AudioLevelMeter analyser={microphone.analyser} />
                <AudioSpectrum analyser={microphone.analyser} />
              </>
            )}
            {!microphone.isCapturing && (
              <p className="practice-muted">Activa el micrófono para ver el espectro y el nivel.</p>
            )}
            {recorder.audioUrl && (
              <div className="recording-player">
                <span>Última grabación</span>
                <audio controls src={recorder.audioUrl}>Tu navegador no reproduce audio.</audio>
              </div>
            )}
          </PracticeWindow>
        )}

        {/* METRÓNOMO */}
        {practiceVisibility.metronome && (
          <PracticeWindow
            id="metronome"
            title="Metrónomo"
            layout={layout}
            z={zOrder.metronome}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('metronome', patch)}
            minWidth={260}
            minHeight={160}
          >
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="bpm-control">
                <span>BPM</span>
                <input
                  type="number" value={bpm} min={40} max={240}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) updateBpm(Math.min(240, Math.max(40, n)));
                  }}
                />
              </label>
              <button type="button" className={metronomePlaying ? 'practice-primary' : ''} onClick={() => setMetronomePlaying((p) => !p)}>
                {metronomePlaying ? 'Ⅱ Pausar' : '▶ Iniciar'}
              </button>
              <button
                type="button"
                onClick={handleTapTempo}
                title="Tap tempo · pulsa al ritmo (4+ veces)"
              >
                Tap
              </button>
              <button type="button" onClick={() => setMetronomeMuted((m) => !m)} title="Silenciar">
                {metronomeMuted ? '🔇' : '🔊'}
              </button>
            </div>
            <input
              className="bpm-slider"
              type="range"
              value={bpm}
              min={40}
              max={240}
              onChange={(e) => updateBpm(Number(e.target.value))}
              aria-label="Velocidad del metrónomo"
            />
            <Metronome bpm={bpm} isPlaying={metronomePlaying} muted={metronomeMuted} />
          </PracticeWindow>
        )}

        {/* DETECTOR */}
        {practiceVisibility.detector && (
          <PracticeWindow
            id="detector"
            title="Detector"
            layout={layout}
            z={zOrder.detector}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('detector', patch)}
            minWidth={280}
            minHeight={200}
          >
            <div className="play-chord-cards">
              <div className="play-chord-card expected">
                <span>Esperado</span>
                <strong>{expectedChords[effectiveChordIndex]?.chord ?? '—'}</strong>
              </div>
              <div className={`play-chord-card detected${detection.detectedChord === expectedChords[effectiveChordIndex]?.chord ? ' matched' : ''}`}>
                <span>Detectado</span>
                <strong>{detection.detectedChord || '—'}</strong>
              </div>
            </div>
            <div className="play-energy-block">
              <div className="play-energy-header">
                <span>Energía</span>
                <span>{detectedNoteNames.length ? `Notas: ${detectedNoteNames.join(', ')}` : '—'}</span>
              </div>
              <div className="play-energy-bar">
                <span style={{ width: `${Math.round(Math.min(1, detection.energy) * 100)}%` }} />
              </div>
            </div>
            <div className="play-tuning-controls">
              <label>Confianza mín.
                <input type="range" min={0.15} max={0.45} step={0.01} value={detectorOverrides.minConfidence}
                  onChange={(e) => setDetectorOverrides((o) => ({ ...o, minConfidence: Number(e.target.value) }))} />
              </label>
              <label>Rango fundamental
                <input type="range" min={48} max={84} step={1} value={detectorOverrides.fundamentalMaxMidi}
                  onChange={(e) => setDetectorOverrides((o) => ({ ...o, fundamentalMaxMidi: Number(e.target.value) }))} />
              </label>
              <label>Peso armónicos
                <input type="range" min={0.1} max={0.8} step={0.02} value={detectorOverrides.harmonicWeight}
                  onChange={(e) => setDetectorOverrides((o) => ({ ...o, harmonicWeight: Number(e.target.value) }))} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <IconButton icon="↑" tooltip="Línea anterior" onClick={retreatManual} />
              <IconButton icon="↓" tooltip="Siguiente línea" onClick={advanceManual} />
              <IconButton icon="↻" tooltip="Reiniciar canción" onClick={handleRestart} />
            </div>
          </PracticeWindow>
        )}

        {/* AUTOSCROLL */}
        {practiceVisibility.autoscroll && (
          <PracticeWindow
            id="autoscroll"
            title="Auto-scroll"
            layout={layout}
            z={zOrder.autoscroll}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('autoscroll', patch)}
            minWidth={260}
            minHeight={140}
          >
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className={manualAutoScroll ? 'practice-primary' : ''} onClick={() => setManualAutoScroll((p) => !p)}>
                {manualAutoScroll ? 'Ⅱ Auto-scroll' : '▶ Auto-scroll'}
              </button>
            </div>
            <label style={{ display: 'grid', gap: 4, fontSize: '0.78rem' }}>
              <span>Velocidad: {manualScrollSpeed} px/s</span>
              <input type="range" min={5} max={120} step={1} value={manualScrollSpeed}
                onChange={(e) => setManualScrollSpeed(Number(e.target.value))} />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={syncScrollWithBpm}
                onChange={(e) => { setSyncScrollWithBpm(e.target.checked); if (e.target.checked) setManualAutoScroll(true); }} />
              <span>⏱️ Sync con BPM (1 línea / 4 tiempos)</span>
            </label>
            {midiPlayer.isLoaded && (
              <p className="practice-muted" style={{ fontSize: '0.72rem' }}>
                Con MIDI cargado y transport=playing, el scroll sigue al MIDI
                (esta velocidad no aplica).
              </p>
            )}
          </PracticeWindow>
        )}

        {/* VOZ */}
        {practiceVisibility.voice && (
          <PracticeWindow
            id="voice"
            title="Voz"
            layout={layout}
            z={zOrder.voice}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('voice', patch)}
            minWidth={260}
            minHeight={180}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className={voiceCommandsEnabled ? 'practice-primary' : ''} onClick={() => setVoiceCommandsEnabled((v) => !v)}>
                {voiceCommandsEnabled ? '🎙️ Comandos ON' : '🔇 Comandos OFF'}
              </button>
              <button type="button" className={karaokeMode ? 'practice-primary' : ''} onClick={() => setKaraokeMode((k) => !k)}>
                {karaokeMode ? '🎤 Karaoke ON' : '🎤 Karaoke OFF'}
              </button>
            </div>
            <p className="practice-muted" style={{ fontSize: '0.78rem' }}>
              {isListening ? 'Escuchando…' : 'Detenido'}
            </p>
            {voice.error && <p className="practice-error">{voice.error}</p>}
            {transcript && (
              <p style={{ fontSize: '0.75rem', color: 'var(--muted-text)' }}>{transcript}</p>
            )}
            <p className="practice-muted" style={{ fontSize: '0.72rem' }}>
              Prueba: <em>"play"</em>, <em>"stop"</em>, <em>"reiniciar"</em>.
            </p>
          </PracticeWindow>
        )}

        {/* TUNER */}
        {practiceVisibility.tuner && (
          <PracticeWindow
            id="tuner"
            title="Afinador"
            layout={layout}
            z={zOrder.tuner}
            onBringToFront={bringToFront}
            onChange={(patch) => updateRect('tuner', patch)}
            minWidth={280}
            minHeight={200}
          >
            <TunerWindow
              analyser={microphone.analyser}
              isCapturing={microphone.isCapturing}
              error={microphone.error}
              onStart={() => void microphone.startCapture()}
              onStop={() => microphone.stopCapture()}
            />
          </PracticeWindow>
        )}

      </div>
    </div>
  );
}