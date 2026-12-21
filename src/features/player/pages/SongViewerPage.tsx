// ============================================================================
// GuitarAPP · Visor de canción (Split View + Modo Play + Karaoke + Voz)
// Ubicación: src/features/player/pages/SongViewerPage.tsx
// Versión:   1.4.0
//
// Fixes:
//   · Una sola instancia de SpeechRecognition (vía useVoiceSync). Comandos
//     de voz (play/stop/reiniciar/1-2-3) reutilizan esa instancia con
//     callbacks estables → ya no se re-monta cada render.
//   · Botones Reiniciar y Detener cuando playMode está activo (header,
//     panel Modo Play y mini bar móvil).
//   · Ventana Modo Play: tamaño por defecto 380×520 y posición abajo-
//     izquierda (x=24, y=innerHeight-540) → no se solapa con Banco.
//   · NOTE_NAMES fuera del componente (evita warning useMemo).
//   · Eliminado voiceLastCommand (no usado).
//   · Restart/Stop mediante refs → callbacks estables para voz.
// ============================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Section, Song } from '@/types/song';
import { ChordLine } from '@/features/player/components/ChordLine';
import { useSettings } from '@/features/settings/SettingsContext';
import { useInterfaceMode } from '@/features/settings/useInterfaceMode';
import { useMicrophone } from '@/features/practice/hooks/useMicrophone';
import { useChordDetector } from '@/features/player/hooks/useChordDetector';
import { useSongSync } from '@/features/player/hooks/useSongSync';
import { flattenChords } from '@/features/player/utils/sequencer';
import { normalizeLyricText, useVoiceSync } from '@/features/player/hooks/useVoiceSync';
import { Metronome } from '@/features/practice/components/Metronome';
import { AudioSpectrum } from '@/features/practice/components/AudioSpectrum';
import { Rnd, type DraggableData } from 'react-rnd';
import { ChordBank } from '@/features/player/components/ChordBank';
import { GripHorizontal } from 'lucide-react';
import { IconButton } from '@/components/IconButton';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

function isTabSection(section: Section): boolean {
  return section.type === 'tab' || section.type === 'intro' || section.lines.some((line) => line.tab.length > 0);
}

function playBeep(freq = 880, durationMs = 120, volume = 0.15) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    setTimeout(() => { void ctx.close(); }, durationMs + 100);
  } catch { /* AudioContext bloqueado sin gesto */ }
}

export function SongViewerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isMobile = useInterfaceMode();

  // ── Estado ───────────────────────────────────────────────────────────
  const [song, setSong] = useState<Song | null>(null);
  const [loading, setLoading] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [playMode, setPlayMode] = useState(false);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [karaokeMode, setKaraokeMode] = useState(false);

  const [manualAutoScroll, setManualAutoScroll] = useState(false);
  const [manualScrollSpeed, setManualScrollSpeed] = useState(30);
  const [bpm, setBpm] = useState(120);
  const [metronomePlaying, setMetronomePlaying] = useState(false);
  const [syncScrollWithBpm, setSyncScrollWithBpm] = useState(false);
  const [metronomeMuted, setMetronomeMuted] = useState(false);

  const [playWindowMinimized, setPlayWindowMinimized] = useState(false);
  const [playSheetOpen, setPlaySheetOpen] = useState(false);
  const [tabsWindowMinimized, setTabsWindowMinimized] = useState(false);
  const [chordBankMinimized, setChordBankMinimized] = useState(false);

  const [chordBankSize, setChordBankSize] = useState({ width: 320, height: 430 });
  const [tabsSize, setTabsSize] = useState({ width: 420, height: 480 });
  const [playWindowSize, setPlayWindowSize] = useState({ width: 380, height: 520 });

  // Posición por defecto: Modo Play abajo-izquierda, Banco arriba-derecha
  const [playPosition, setPlayPosition] = useState(() => ({
    x: 24,
    y: Math.max(80, window.innerHeight - 540),
  }));
  const [tabsPosition, setTabsPosition] = useState({ x: 24, y: 112 });
  const [chordBankPositionState, setChordBankPositionState] = useState(() => ({
    x: Math.max(16, window.innerWidth - 360),
    y: 80,
  }));
  const [activeWindow, setActiveWindow] = useState<'play' | 'chords' | 'tabs' | null>(null);

  const [mobileHeaderMenuOpen, setMobileHeaderMenuOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [voiceCommandsEnabled, setVoiceCommandsEnabled] = useState(false);
  const [detectorOverrides, setDetectorOverrides] = useState({
    minConfidence: 0.22,
    fundamentalMaxMidi: 64,
    harmonicWeight: 0.42,
  });

  // ── Refs ─────────────────────────────────────────────────────────────
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tabBlockRefs = useRef<(HTMLElement | null)[]>([]);
  const tabsContainerRef = useRef<HTMLElement | null>(null);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const scrollAccumulatorRef = useRef<number>(0);
  const [sungWords, setSungWords] = useState<string[]>([]);
  const karaokeCandidateRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);   // ← AÑADIR

  // ── Settings ─────────────────────────────────────────────────────────
  const {
    interfaceMode, setInterfaceMode, showTabs, showChordBank, chordBankPosition,
    playLayout, playShowSpectrum, playShowMetronome, playShowAutoScroll,
    playShowNav, setPlayLayout, setShowTabs,
  } = useSettings();

  // ── Micrófono ────────────────────────────────────────────────────────
  const microphone = useMicrophone();
  const micRef = useRef(microphone);
  useEffect(() => { micRef.current = microphone; });

  // ── Voz: una sola instancia para comandos y karaoke ──────────────────
  const voiceHandleRef = useRef<(phrase: string) => void>(() => {});
  const handleFinalPhrase = useCallback((phrase: string) => {
    voiceHandleRef.current(phrase);
  }, []);
  const voice = useVoiceSync({ onFinalPhrase: handleFinalPhrase });
  const {
    transcript: voiceTranscript,
    isListening: voiceIsListening,
    startListening: voiceStart,
    stopListening: voiceStop,
  } = voice;
  const voiceStopRef = useRef(voiceStop);
  useEffect(() => { voiceStopRef.current = voiceStop; });

  useEffect(() => {
    setChordBankPositionState(chordBankPosition === 'top'
      ? { x: 24, y: 80 }
      : { x: Math.max(16, window.innerWidth - 360), y: 80 });
  }, [chordBankPosition]);

  // ── Acordes esperados, detección y sync ──────────────────────────────
  const expectedChords = useMemo(() => (song ? flattenChords(song) : []), [song]);

  const detection = useChordDetector(
    microphone.analyser,
    playMode && microphone.isCapturing,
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

  const sync = useSongSync(
    expectedChords,
    detection.detectedChord,
    detection.confidence,
    playMode && microphone.isCapturing,
    detectedNoteNames,
  );
  const { advanceManual, retreatManual, restart, songEnded } = sync;

  // Refs que sostienen callbacks estables
  const restartRef = useRef(restart);
  const playModeRef = useRef(playMode);
  const countdownRef = useRef(countdown);
  const voiceCommandsEnabledRef = useRef(voiceCommandsEnabled);
  useEffect(() => {
    restartRef.current = restart;
    playModeRef.current = playMode;
    countdownRef.current = countdown;
    voiceCommandsEnabledRef.current = voiceCommandsEnabled;
  });

  // ── Callbacks estables de Play / Stop / Countdown ────────────────────
  const startPlayWithCountdown = useCallback(() => {
    if (countdownRef.current !== null) return;
    restartRef.current();
    setCountdown(3);
    playBeep(660, 140);
    let current = 3;
    const interval = window.setInterval(() => {
      current -= 1;
      if (current > 0) {
        setCountdown(current);
        playBeep(660, 140);
      } else {
        window.clearInterval(interval);
        setCountdown(null);
        playBeep(990, 220);
        if (!playModeRef.current) {
          setPlayMode(true);
          void micRef.current.startCapture();
        }
        setManualAutoScroll(true);
      }
    }, 800);
  }, []);

  const stopPlay = useCallback(() => {
    setPlayMode(false);
    setPlaySheetOpen(false);
    setKaraokeMode(false);
    setManualAutoScroll(false);
    setMetronomePlaying(false);
    setSyncScrollWithBpm(false);
    setCountdown(null);
    lineRefs.current.forEach((line) => line?.style.setProperty('--line-progress', '0'));
    voiceStopRef.current();
    micRef.current.stopCapture();
  }, []);

  // Voz → callbacks (se rellena por efecto para leer los actuales)
  useEffect(() => {
    voiceHandleRef.current = (phrase: string) => {
      if (!voiceCommandsEnabledRef.current || !phrase) return;
      const p = phrase.toLowerCase().trim();
      if (/\b(play|iniciar|empezar|comenzar|vamos)\b/.test(p)) {
        startPlayWithCountdown();
      } else if (/\b(stop|para|parar|detener|alto)\b/.test(p)) {
        stopPlay();
      } else if (/\b(reiniciar|restart|principio|reset)\b/.test(p)) {
        startPlayWithCountdown();
      } else if (/\b(uno|dos|tres)\b/.test(p)) {
        startPlayWithCountdown();
      }
    };
  }, [startPlayWithCountdown, stopPlay]);

  // Una sola escucha activa: karaoke O comandos
  useEffect(() => {
    const shouldListen = karaokeMode || voiceCommandsEnabled;
    if (shouldListen && !voiceIsListening) voiceStart();
    else if (!shouldListen && voiceIsListening) voiceStop();
  }, [karaokeMode, voiceCommandsEnabled, voiceIsListening, voiceStart, voiceStop]);

  // ── Carga de canción ─────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    if (!id) { setLoading(false); return; }
    void db.songs.get(id).then((stored) => {
      if (!active) return;
      setSong(stored ?? null);
      setLoading(false);
      if (stored?.bpm) setBpm(Math.min(240, Math.max(40, stored.bpm)));
    }).catch((error: unknown) => {
      console.error('No se pudo cargar la canción', error);
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  // ── Scroll a la línea activa ─────────────────────────────────────────
  const scrollToLine = useCallback((index: number) => {
    const lineElement = lineRefs.current[index];
    if (!lineElement) return;
    const container = scrollContainerRef.current;
    if (container) {
      const top = lineElement.offsetTop - container.clientHeight / 2 + lineElement.clientHeight / 2;
      container.scrollTo({ top, behavior: 'smooth' });
      return;
    }
    const rect = lineElement.getBoundingClientRect();
    const top = rect.top + window.scrollY - window.innerHeight / 2 + rect.height / 2;
    window.scrollTo({ top, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!playMode || !song) return;
    let globalLineIndex = 0;
    let targetIndex = 0;
    for (let sectionIndex = 0; sectionIndex < song.sections.length; sectionIndex += 1) {
      const section = song.sections[sectionIndex];
      for (let lineIndex = 0; lineIndex < section.lines.length; lineIndex += 1) {
        if (section.lines[lineIndex].tab.length > 0) continue;
        if (sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex) {
          targetIndex = globalLineIndex;
        }
        globalLineIndex += 1;
      }
    }
    const frame = requestAnimationFrame(() => scrollToLine(targetIndex));
    return () => cancelAnimationFrame(frame);
  }, [playMode, song, scrollToLine, sync.activeSectionIndex, sync.activeLineIndex]);

  // ── Progreso visual con BPM ──────────────────────────────────────────
  useEffect(() => {
    if (!playMode || !syncScrollWithBpm || !song) {
      lineRefs.current.forEach((line) => line?.style.setProperty('--line-progress', '0'));
      return;
    }
    let globalLineIndex = 0;
    let targetIndex = 0;
    for (let sectionIndex = 0; sectionIndex < song.sections.length; sectionIndex += 1) {
      const section = song.sections[sectionIndex];
      for (let lineIndex = 0; lineIndex < section.lines.length; lineIndex += 1) {
        if (section.lines[lineIndex].tab.length > 0) continue;
        if (sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex) {
          targetIndex = globalLineIndex;
        }
        globalLineIndex += 1;
      }
    }
    lineRefs.current.forEach((line) => line?.style.setProperty('--line-progress', '0'));
    const activeLine = lineRefs.current[targetIndex];
    if (!activeLine) return;
    const duration = (60000 / Math.min(240, Math.max(40, bpm))) * 4;
    const startedAt = performance.now();
    let frameId = 0;
    const updateProgress = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      activeLine.style.setProperty('--line-progress', progress.toFixed(4));
      if (progress < 1) frameId = requestAnimationFrame(updateProgress);
    };
    frameId = requestAnimationFrame(updateProgress);
    return () => cancelAnimationFrame(frameId);
  }, [bpm, playMode, song, sync.activeSectionIndex, sync.activeLineIndex, syncScrollWithBpm]);

  // ── Auto-scroll manual con acumulador fraccionario (< 30 px/s) ───────
  useEffect(() => {
    if (!playMode || !manualAutoScroll) return;
    if (syncScrollWithBpm) {
      const safeBpm = Math.min(240, Math.max(40, bpm));
      const interval = window.setInterval(() => advanceManual(), (60000 / safeBpm) * 4);
      return () => window.clearInterval(interval);
    }
    let frameId = 0;
    let previousTime = performance.now();
    scrollAccumulatorRef.current = 0;
    const scrollByVelocity = (now: number) => {
      const deltaSeconds = Math.max(0, Math.min(0.1, (now - previousTime) / 1000));
      previousTime = now;
      scrollAccumulatorRef.current += manualScrollSpeed * deltaSeconds;
      const wholePixels = Math.trunc(scrollAccumulatorRef.current);
      if (wholePixels !== 0) {
        scrollAccumulatorRef.current -= wholePixels;
        const container = scrollContainerRef.current;
        if (container) container.scrollTop += wholePixels;
        else window.scrollBy(0, wholePixels);
      }
      frameId = requestAnimationFrame(scrollByVelocity);
    };
    frameId = requestAnimationFrame(scrollByVelocity);
    return () => cancelAnimationFrame(frameId);
  }, [manualAutoScroll, manualScrollSpeed, playMode, syncScrollWithBpm, advanceManual, bpm]);

  // ── Atajos de teclado ────────────────────────────────────────────────
  useEffect(() => {
    if (!playMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); advanceManual(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); retreatManual(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playMode, advanceManual, retreatManual]);

  // ── Karaoke ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!karaokeMode || !song || !voiceTranscript) {
      setSungWords([]);
      karaokeCandidateRef.current = 0;
      return;
    }
    const activeSection = song.sections[sync.activeSectionIndex];
    const activeLine = activeSection?.lines[sync.activeLineIndex];
    if (!activeLine?.text) return;
    const lineWords = normalizeLyricText(activeLine.text).split(' ').filter(Boolean);
    const transcriptWords = normalizeLyricText(voiceTranscript).split(' ').filter(Boolean);
    const matched = lineWords.filter((word) => transcriptWords.includes(word));
    setSungWords(Array.from(new Set(matched)));
    const normalizedLine = normalizeLyricText(activeLine.text);
    const ratio = lineWords.length === 0 ? 0 : matched.length / lineWords.length;
    const linePresent = transcriptWords.join(' ').includes(normalizedLine);
    if (linePresent || ratio >= 0.8) {
      const now = performance.now();
      if (karaokeCandidateRef.current === 0) karaokeCandidateRef.current = now;
      if (now - karaokeCandidateRef.current >= 350) {
        karaokeCandidateRef.current = 0;
        advanceManual();
      }
    } else {
      karaokeCandidateRef.current = 0;
    }
  }, [advanceManual, karaokeMode, song, sync.activeLineIndex, sync.activeSectionIndex, voiceTranscript]);

  // ── Sincronización de tablaturas/riffs ───────────────────────────────
  useEffect(() => {
    if (!playMode || !song) {
      tabBlockRefs.current.forEach((block) => block?.classList.remove('tab-section-active'));
      return;
    }
    const activeSection = song.sections[sync.activeSectionIndex];
    if (!activeSection) return;
    const activeLine = activeSection.lines[sync.activeLineIndex];
    const activeDescription = `${activeLine?.text ?? ''} ${activeLine?.annotation ?? ''}`;
    const riffMatch = activeDescription.match(/(?:\briff\s*|\br\.?\s*)([1-3])\b/i);
    const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const activeType = normalized(activeSection.type);
    const activeLabel = normalized(activeSection.label);
    const blocks = tabBlockRefs.current.filter((block): block is HTMLElement => Boolean(block));
    const riffSection = riffMatch
      ? blocks.find((block) => /riff/.test(normalized(block.dataset.sectionLabel ?? '')))
      : undefined;
    const matchingBlock = riffSection
      ?? blocks.find((block) => Number(block.dataset.sectionIndex) === sync.activeSectionIndex)
      ?? blocks.find((block) => {
        const type = normalized(block.dataset.sectionType ?? '');
        const label = normalized(block.dataset.sectionLabel ?? '');
        return type === activeType || label.includes(activeLabel) || activeLabel.includes(label);
      })
      ?? (activeType === 'verse' ? blocks.find((block) => /riff/.test(normalized(block.dataset.sectionLabel ?? ''))) : undefined);
    blocks.forEach((block) => {
      const active = block === matchingBlock;
      block.classList.toggle('tab-section-active', active);
      block.querySelectorAll<HTMLElement>('[data-riff]').forEach((riffElement) => {
        const matchesRiff = Boolean(riffMatch && riffElement.dataset.riff === riffMatch[1]);
        riffElement.classList.toggle('tab-riff-active', active && matchesRiff);
      });
    });
    const riffTarget = matchingBlock?.querySelector<HTMLElement>('[data-riff].tab-riff-active');
    (riffTarget ?? matchingBlock)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [playMode, song, sync.activeSectionIndex, sync.activeLineIndex]);

  // ── BPM helpers ──────────────────────────────────────────────────────
  const updateBpm = (nextBpm: number) => {
    const safeBpm = Math.min(240, Math.max(40, nextBpm));
    setBpm(safeBpm);
    if (!song) return;
    const updated = { ...song, bpm: safeBpm, updatedAt: Date.now(), syncState: 'dirty' as const };
    setSong(updated);
    void db.songs.put(updated).catch((error: unknown) => console.error('No se pudo guardar el BPM', error));
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) taps.length = 0;
    taps.push(now);
    if (taps.length > 1) {
      const recent = taps.slice(-5);
      const intervals = recent.slice(1).map((time, index) => time - recent[index]);
      const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
      if (average > 250 && average < 1500) updateBpm(Math.round(60000 / average));
    }
    if (taps.length > 5) tapTimesRef.current = taps.slice(-5);
  };

  const snapToEdges = (data: DraggableData): { x: number; y: number } => {
    let x = data.x; let y = data.y;
    if (x < 50) x = 0;
    if (x + data.node.offsetWidth > window.innerWidth - 50) x = Math.max(0, window.innerWidth - data.node.offsetWidth);
    if (y < 50) y = 0;
    if (y + data.node.offsetHeight > window.innerHeight - 50) y = Math.max(0, window.innerHeight - data.node.offsetHeight);
    return { x, y };
  };

  const togglePlayMode = () => {
    if (playMode) { stopPlay(); return; }
    setPlayMode(true);
    if (isMobile) setPlaySheetOpen(true);
    void microphone.startCapture();
  };

  // ── Render guards ────────────────────────────────────────────────────
  if (loading) return <section className="viewer-state"><p>Cargando canción…</p></section>;
  if (!song) return <section className="viewer-state"><h1>Canción no encontrada</h1><Link to="/library">Volver a la biblioteca</Link></section>;

  const tabSections = song.sections.filter(isTabSection);
  const hasTabs = song.sections.some((section) => section.lines.some((line) => line.tab.length > 0));
  const effectiveShowTabs = showTabs && hasTabs;

  const getLyricLineIndex = (targetSectionIndex: number, targetLineIndex: number): number => {
    let globalIndex = 0;
    for (let sectionIndex = 0; sectionIndex < song.sections.length; sectionIndex += 1) {
      for (let lineIndex = 0; lineIndex < song.sections[sectionIndex].lines.length; lineIndex += 1) {
        if (song.sections[sectionIndex].lines[lineIndex].tab.length > 0) continue;
        if (sectionIndex === targetSectionIndex && lineIndex === targetLineIndex) return globalIndex;
        globalIndex += 1;
      }
    }
    return 0;
  };

  const songChords = Array.from(new Set(expectedChords.map((item) => item.chord)));

  return (
    <article className={`song-viewer w-full max-w-none px-4${isMobile ? ' layout-mobile' : ' layout-pc'}${playMode ? ' play-mode-active' : ''}`} lang="es">
      <header className={`song-header${isMobile ? ' song-header-mobile' : ''}`}>
        {isMobile ? (
          <>
            <button type="button" className="mobile-back-button" aria-label="Volver a la biblioteca" onClick={() => navigate('/library')}>←</button>
            <div className="song-heading"><h1 title={song.title}>{song.title}</h1></div>
            <IconButton icon="🎸" tooltip="Modo Play" pressed={playMode} variant={playMode ? 'active' : 'default'} onClick={togglePlayMode} className="mobile-play-button" />
            <IconButton icon="≡" tooltip="Menú del visor" pressed={mobileHeaderMenuOpen} variant={mobileHeaderMenuOpen ? 'active' : 'default'} onClick={() => setMobileHeaderMenuOpen((open) => !open)} className="mobile-header-menu" />
            {mobileHeaderMenuOpen && (
              <div className="mobile-header-dropdown">
                <button type="button" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}/edit`)}>✏️ Editar</button>
                <label className="guide-toggle"><input type="checkbox" checked={showGuides} onChange={(event) => setShowGuides(event.target.checked)} />Mostrar guías</label>
                <label className="guide-toggle"><input type="checkbox" checked={showTabs} onChange={(event) => setShowTabs(event.target.checked)} />Mostrar tablaturas</label>
                <button type="button" onClick={() => setInterfaceMode(interfaceMode === 'mobile' ? 'pc' : 'mobile')}>Cambiar modo a {interfaceMode === 'mobile' ? 'PC' : 'Móvil'}</button>
              </div>
            )}
          </>
        ) : (
          <>
            <Link className="back-link" to="/library" aria-label="Volver a la biblioteca">← Biblioteca</Link>
            <div className="song-heading"><h1>{song.title}</h1><p>{song.artist || 'Artista desconocido'} <span>· Tono {song.key || '—'}</span></p></div>
            <div className="viewer-header-actions">
              {playMode ? (
                <>
                  <IconButton icon="↻" tooltip="Reiniciar con cuenta atrás 3-2-1" onClick={startPlayWithCountdown} />
                  <IconButton icon="⏹" tooltip="Detener reproducción" onClick={stopPlay} />
                </>
              ) : (
                <IconButton icon="▶" tooltip="Play Song (cuenta atrás 3-2-1)" onClick={startPlayWithCountdown} />
              )}
              <IconButton
                icon={voiceCommandsEnabled ? '🎙️' : '🔇'}
                tooltip={voiceCommandsEnabled ? 'Desactivar comandos de voz' : 'Activar comandos de voz (play/stop/reiniciar)'}
                pressed={voiceCommandsEnabled}
                variant={voiceCommandsEnabled ? 'active' : 'default'}
                onClick={() => setVoiceCommandsEnabled((v) => !v)}
              />
              <IconButton icon="←" tooltip="Volver a la biblioteca" onClick={() => navigate('/library')} />
              <IconButton icon="✏️" tooltip="Editar canción" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}/edit`)} />
              <IconButton icon="≡" tooltip="Mostrar guías" pressed={showGuides} variant={showGuides ? 'active' : 'default'} onClick={() => setShowGuides((visible) => !visible)} />
              <IconButton icon="🎸" tooltip="Modo Play" pressed={playMode} variant={playMode ? 'active' : 'default'} onClick={togglePlayMode} />
            </div>
          </>
        )}
      </header>

      {countdown !== null && (
        <div className="countdown-overlay" role="alert" aria-live="assertive">
          <div className="countdown-circle">{countdown}</div>
          <p>Prepárate…</p>
        </div>
      )}

      {playMode && songEnded && (
        <div className="song-ended-overlay" role="dialog" aria-label="Fin de la canción">
          <div className="song-ended-card">
            <h3>Canción terminada</h3>
            <p>¿Qué quieres hacer?</p>
            <div className="song-ended-actions">
              <button type="button" onClick={() => { restart(); startPlayWithCountdown(); }}>↻ Reiniciar</button>
              <button type="button" onClick={() => navigate('/library')}>🎵 Biblioteca</button>
              <button type="button" onClick={() => { stopPlay(); restart(); }}>✕ Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {playMode && (isMobile ? (
        <>
          <div className="play-mini-bar">
            <div className="play-mini-spectrum"><span /><span /><span /><span /></div>
            <div className="play-mini-status">
              {microphone.error || !window.isSecureContext
                ? <strong>🎤 Requiere HTTPS · Manual</strong>
                : <><strong>Esperado: {expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong><span>Detectado: {detection.detectedChord || '—'}</span></>}
            </div>
            <div className="play-mini-actions">
              <IconButton icon="↻" tooltip="Reiniciar" onClick={startPlayWithCountdown} />
              <IconButton icon="⏹" tooltip="Detener" onClick={stopPlay} />
              <IconButton icon={metronomePlaying ? 'Ⅱ' : '▶'} tooltip="Metrónomo" pressed={metronomePlaying} variant={metronomePlaying ? 'active' : 'default'} onClick={() => setMetronomePlaying((playing) => !playing)} />
              <IconButton icon="Tap" tooltip="Tap tempo" onClick={handleTapTempo} />
              <IconButton icon={playSheetOpen ? '⌄' : '⌃'} tooltip={playSheetOpen ? 'Cerrar controles' : 'Ampliar controles'} pressed={playSheetOpen} onClick={() => setPlaySheetOpen((open) => !open)} />
            </div>
          </div>
          {playSheetOpen && (
            <>
              <button type="button" className="play-sheet-backdrop" aria-label="Cerrar controles de Modo Play" onClick={() => setPlaySheetOpen(false)} />
              <div className="play-mobile-expanded" role="dialog" aria-label="Controles de Modo Play">
                <button type="button" className="play-sheet-handle" onClick={() => setPlaySheetOpen(false)}><span /></button>
                <aside className="play-feedback play-bottom-sheet-content">
                  <div className="play-chord-cards">
                    <div className="play-chord-card expected"><span>Esperado</span><strong>{expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong></div>
                    <div className={`play-chord-card detected${detection.detectedChord === expectedChords[sync.activeChordIndex]?.chord ? ' matched' : ''}`}><span>Detectado</span><strong>{detection.detectedChord || '—'}</strong></div>
                  </div>
                  {playShowSpectrum && (
                    <div className="play-energy-block">
                      <div className="play-energy-header"><span>Energía</span><span>{detectedNoteNames.length ? `Notas: ${detectedNoteNames.join(', ')}` : '—'}</span></div>
                      <div className="play-energy-bar"><span style={{ width: `${Math.round(Math.min(1, detection.energy) * 100)}%` }} /></div>
                      {microphone.analyser && <AudioSpectrum analyser={microphone.analyser} />}
                    </div>
                  )}
                  <div className="play-tuning-controls">
                    <label>Confianza mín. <input type="range" min={0.15} max={0.45} step={0.01} value={detectorOverrides.minConfidence} onChange={(e) => setDetectorOverrides((o) => ({ ...o, minConfidence: Number(e.target.value) }))} /></label>
                    <label>Rango fundamental <input type="range" min={48} max={84} step={1} value={detectorOverrides.fundamentalMaxMidi} onChange={(e) => setDetectorOverrides((o) => ({ ...o, fundamentalMaxMidi: Number(e.target.value) }))} /></label>
                    <label>Peso armónicos <input type="range" min={0.1} max={0.8} step={0.02} value={detectorOverrides.harmonicWeight} onChange={(e) => setDetectorOverrides((o) => ({ ...o, harmonicWeight: Number(e.target.value) }))} /></label>
                  </div>
                  {playShowNav && <div className="play-fallback-controls"><IconButton icon="↑" tooltip="Línea anterior" onClick={retreatManual} /><IconButton icon="↓" tooltip="Siguiente línea" onClick={advanceManual} /></div>}
                  {playShowAutoScroll && (
                    <div className="manual-scroll-controls">
                      <IconButton icon={manualAutoScroll ? '⏸' : '▶'} tooltip="Auto-scroll" pressed={manualAutoScroll} variant={manualAutoScroll ? 'active' : 'default'} onClick={() => setManualAutoScroll((active) => !active)} />
                      <label><span>Velocidad: {manualScrollSpeed} px/s</span><input type="range" min="5" max="120" step="1" value={manualScrollSpeed} onChange={(event) => setManualScrollSpeed(Number(event.target.value))} /></label>
                    </div>
                  )}
                  {playShowMetronome && (
                    <section className="play-metronome">
                      <strong>Metrónomo</strong>
                      <label className="play-bpm-control"><span>BPM</span><input type="number" min="40" max="240" value={bpm} onChange={(event) => updateBpm(Number(event.target.value))} /></label>
                      <Metronome bpm={bpm} isPlaying={metronomePlaying} muted={metronomeMuted} />
                    </section>
                  )}
                </aside>
              </div>
            </>
          )}
          <button type="button" className={`play-sheet-fab${playSheetOpen ? ' sheet-open' : ''}`} onClick={() => setPlaySheetOpen((open) => !open)} aria-label={playSheetOpen ? 'Cerrar controles de Modo Play' : 'Abrir controles de Modo Play'}>🎸</button>
        </>
      ) : (
        <Rnd
          default={{ x: playPosition.x, y: playPosition.y, width: playWindowSize.width, height: playWindowSize.height }}
          minWidth={340}
          minHeight={480}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          cancel=".no-drag"
          enableResizing={playWindowMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          size={playWindowMinimized ? { width: 340, height: 48 } : playWindowSize}
          onResizeStop={(_event, _direction, ref) => setPlayWindowSize({ width: ref.offsetWidth, height: ref.offsetHeight })}
          className="floating-window floating-play-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md"
          position={playPosition}
          onDragStop={(_event, data) => setPlayPosition(snapToEdges(data))}
          style={{ zIndex: activeWindow === 'play' ? 60 : 50 }}
          onMouseDown={() => setActiveWindow('play')}
          onFocus={() => setActiveWindow('play')}
        >
          <aside className={`play-feedback play-layout-${playLayout} w-full h-full flex flex-col min-w-0 overflow-hidden`}>
            <header className="window-drag-handle sticky top-0 z-10 cursor-move select-none bg-[var(--surface-color)] border-b px-3 py-1.5 flex items-center justify-between" onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button')) event.stopPropagation(); }}>
              <strong><GripHorizontal size={16} aria-hidden="true" />Modo Play</strong>
              <div className="flex items-center gap-1 no-drag">
                <IconButton icon={playLayout === 'simple' ? '⇱' : '⊞'} tooltip={playLayout === 'simple' ? 'Usar vista columnas' : 'Usar vista simple'} onClick={() => setPlayLayout(playLayout === 'simple' ? 'columns' : 'simple')} />
                <IconButton icon="↻" tooltip="Reiniciar con cuenta atrás" onClick={startPlayWithCountdown} />
                <IconButton icon="⏹" tooltip="Detener reproducción" onClick={stopPlay} />
                <IconButton icon={playWindowMinimized ? '▢' : '—'} tooltip={playWindowMinimized ? 'Restaurar panel de Play' : 'Minimizar panel de Play'} onClick={() => setPlayWindowMinimized((minimized) => !minimized)} />
              </div>
            </header>
            {!playWindowMinimized && (
              <div className="play-window-body overflow-y-auto overflow-x-hidden p-2 flex-1 min-w-0">
                {playLayout === 'simple' ? (
                  <div className="play-simple-row">
                    {playShowSpectrum && <div className="play-mini-spectrum"><span /><span /><span /><span /></div>}
                    <strong>Esperado: {expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong>
                    <span>Detectado: {detection.detectedChord || '—'}</span>
                    <strong>{bpm} BPM</strong>
                  </div>
                ) : (
                  <div className="play-layout-content">
                    <div className="play-chord-cards">
                      <div className="play-chord-card expected">
                        <span>Esperado</span>
                        <strong>{expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong>
                      </div>
                      <div className={`play-chord-card detected${detection.detectedChord === expectedChords[sync.activeChordIndex]?.chord ? ' matched' : ''}`}>
                        <span>Detectado</span>
                        <strong>{detection.detectedChord || '—'}</strong>
                      </div>
                    </div>

                    {playShowSpectrum && (
                      <div className="play-energy-block">
                        <div className="play-energy-header">
                          <span>Energía / Espectro</span>
                          <span>{detectedNoteNames.length ? `Notas: ${detectedNoteNames.join(', ')}` : '—'}</span>
                        </div>
                        <div className="play-energy-bar">
                          <span style={{ width: `${Math.round(Math.min(1, detection.energy) * 100)}%` }} />
                        </div>
                        {microphone.analyser && <AudioSpectrum analyser={microphone.analyser} />}
                        <div className="play-tuning-controls">
                          <label>Confianza mín. <input type="range" min={0.15} max={0.45} step={0.01} value={detectorOverrides.minConfidence} onChange={(e) => setDetectorOverrides((o) => ({ ...o, minConfidence: Number(e.target.value) }))} /></label>
                          <label>Rango fundamental <input type="range" min={48} max={84} step={1} value={detectorOverrides.fundamentalMaxMidi} onChange={(e) => setDetectorOverrides((o) => ({ ...o, fundamentalMaxMidi: Number(e.target.value) }))} /></label>
                          <label>Peso armónicos <input type="range" min={0.1} max={0.8} step={0.02} value={detectorOverrides.harmonicWeight} onChange={(e) => setDetectorOverrides((o) => ({ ...o, harmonicWeight: Number(e.target.value) }))} /></label>
                        </div>
                      </div>
                    )}

                    {playShowNav && (
                      <div className="play-fallback-controls">
                        <IconButton icon="↑" tooltip="Línea anterior" onClick={retreatManual} />
                        <IconButton icon="↓" tooltip="Siguiente línea" onClick={advanceManual} />
                      </div>
                    )}

                    {playShowAutoScroll && (
                      <details className="play-collapsible" open>
                        <summary>Auto-scroll</summary>
                        <div className="manual-scroll-controls">
                          <IconButton icon={manualAutoScroll ? '⏸' : '▶'} tooltip="Auto-scroll" pressed={manualAutoScroll} variant={manualAutoScroll ? 'active' : 'default'} onClick={() => setManualAutoScroll((active) => !active)} />
                          <label>
                            <span>Velocidad: {manualScrollSpeed} px/s</span>
                            <input type="range" min="5" max="120" step="1" value={manualScrollSpeed} onChange={(event) => setManualScrollSpeed(Number(event.target.value))} />
                          </label>
                          <label className="bpm-sync-toggle">
                            <input type="checkbox" checked={syncScrollWithBpm} onChange={(event) => { setSyncScrollWithBpm(event.target.checked); if (event.target.checked) setManualAutoScroll(true); }} />
                            <span title="Sincronizar scroll con BPM">⏱️ BPM (1 línea / 4 tiempos)</span>
                          </label>
                        </div>
                      </details>
                    )}

                    {playShowMetronome && (
                      <details className="play-collapsible" open>
                        <summary>Metrónomo</summary>
                        <section className="play-metronome">
                          <div className="metronome-actions">
                            <IconButton icon={metronomeMuted ? '🔇' : '🔊'} tooltip="Silenciar" onClick={() => setMetronomeMuted((muted) => !muted)} />
                            <IconButton icon="Tap" tooltip="Tap tempo" onClick={handleTapTempo} />
                            <IconButton icon={metronomePlaying ? 'Ⅱ' : '▶'} tooltip="Metrónomo" pressed={metronomePlaying} variant={metronomePlaying ? 'active' : 'default'} onClick={() => setMetronomePlaying((playing) => !playing)} />
                            <label className="play-bpm-control">
                              <span>BPM</span>
                              <input type="number" min="40" max="240" value={bpm} onChange={(event) => updateBpm(Number(event.target.value))} />
                            </label>
                          </div>
                          <Metronome bpm={bpm} isPlaying={metronomePlaying} muted={metronomeMuted} />
                        </section>
                      </details>
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        </Rnd>
      ))}

      <section ref={scrollContainerRef} className={`lyrics-column${showGuides ? ' show-guides' : ''}`} aria-label="Letra y acordes">
        {song.sections.map((section, sectionIndex) => (
          <section className="song-section" key={`${section.type}-${section.label}`}>
            <div className="section-heading"><span>{section.type}</span><h2>{section.label}</h2></div>
            <div className="section-lines">
              {section.lines.map((line, lineIndex) => line.tab.length > 0 ? null : (
                <div
                  className={playMode && sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex ? 'lyric-line-active' : 'lyric-line'}
                  ref={(element) => { lineRefs.current[getLyricLineIndex(sectionIndex, lineIndex)] = element; }}
                  key={lineIndex}
                >
                  <ChordLine line={line} isActive={sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex} onChordClick={(chord) => setSelectedChord(chord)} matchedChord={sync.lastMatchedChord} sungWords={sungWords} />
                  {playMode && sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex && (
                    <>
                      <span className={`play-progress-cursor${microphone.isCapturing ? ' listening' : ''}`} aria-hidden="true" />
                      <span className="play-progress-marker" aria-hidden="true">▶</span>
                      <span className="play-progress-track" aria-hidden="true"><span /></span>
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </section>

      {showChordBank && !isMobile && (
        <Rnd
          default={{ x: chordBankPositionState.x, y: chordBankPositionState.y, width: chordBankSize.width, height: chordBankSize.height }}
          position={chordBankPositionState}
          size={chordBankMinimized ? { width: 200, height: 42 } : chordBankSize}
          onResizeStop={(_event, _direction, ref) => setChordBankSize({ width: ref.offsetWidth, height: ref.offsetHeight })}
          onDragStop={(_event, data) => setChordBankPositionState(snapToEdges(data))}
          style={{ zIndex: activeWindow === 'chords' ? 50 : 40 }}
          onMouseDown={() => setActiveWindow('chords')}
          onFocus={() => setActiveWindow('chords')}
          minWidth={260}
          minHeight={180}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          cancel=".no-drag"
          enableResizing={chordBankMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          className="floating-window floating-chord-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md"
        >
          <ChordBank chords={songChords} selectedChord={selectedChord} activeChord={expectedChords[sync.activeChordIndex]?.chord ?? null} minimized={chordBankMinimized} onMinimize={() => setChordBankMinimized((minimized) => !minimized)} title="Banco" dragHandle />
        </Rnd>
      )}

      {showChordBank && isMobile && <ChordBank chords={songChords} selectedChord={selectedChord} activeChord={expectedChords[sync.activeChordIndex]?.chord ?? null} title="Banco" mobile />}

      {effectiveShowTabs && (
        <Rnd
          default={{ x: tabsPosition.x, y: tabsPosition.y, width: tabsSize.width, height: tabsSize.height }}
          minWidth={280}
          minHeight={42}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          cancel=".no-drag"
          enableDragging={!tabsWindowMinimized}
          enableResizing={tabsWindowMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          size={tabsWindowMinimized ? { width: 200, height: 42 } : tabsSize}
          onResizeStop={(_event, _direction, ref) => setTabsSize({ width: ref.offsetWidth, height: ref.offsetHeight })}
          disableResizing={tabsWindowMinimized}
          className={`floating-window floating-tabs-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md${tabsWindowMinimized ? ' tabs-minimized' : ''}`}
          position={tabsPosition}
          onDragStop={(_event, data) => setTabsPosition(snapToEdges(data))}
          style={{ zIndex: activeWindow === 'tabs' ? 50 : 40 }}
          onMouseDown={() => setActiveWindow('tabs')}
          onFocus={() => setActiveWindow('tabs')}
        >
          <aside ref={tabsContainerRef} className="tabs-column flex flex-col h-full overflow-hidden" aria-label="Tablaturas">
            <header className="window-drag-handle sticky top-0 z-10 bg-[var(--surface-color)] border-b px-3 py-1.5 flex items-center justify-between cursor-move select-none">
              <strong className="flex items-center gap-2"><GripHorizontal size={16} aria-hidden="true" />Tablaturas</strong>
              <IconButton icon={tabsWindowMinimized ? '▢' : '—'} tooltip={tabsWindowMinimized ? 'Restaurar tablaturas' : 'Minimizar tablaturas'} onClick={() => setTabsWindowMinimized((minimized) => !minimized)} />
            </header>
            {!tabsWindowMinimized && (
              <div className="tabs-window-body overflow-y-auto p-4 flex-1 min-w-0">
                {tabSections.length === 0 ? (
                  <p className="column-empty">Esta canción no contiene tablaturas.</p>
                ) : (
                  tabSections.map((section) => {
                    const sectionIndex = song.sections.indexOf(section);
                    return (
                      <section
                        className="tab-section"
                        key={`${section.type}-${section.label}`}
                        ref={(element) => { tabBlockRefs.current[sectionIndex] = element; }}
                        data-section-index={sectionIndex}
                        data-section-label={section.label}
                        data-section-type={section.type}
                      >
                        <h2>{section.label}</h2>
                        {section.lines.filter((line) => line.tab.length > 0).map((line, lineIndex) => {
                          const tabLines = line.tab.join('\n').split('\n');
                          return (
                            <pre className="tab-block max-w-full overflow-x-auto whitespace-pre font-mono" key={lineIndex} data-riff={line.annotation.match(/(?:\briff\s*|\br\.?\s*)([1-3])\b/i)?.[1] ?? line.text.match(/(?:\briff\s*|\br\.?\s*)([1-3])\b/i)?.[1]}>{tabLines.map((tabLine, tabLineIndex) => {
                              const riffMatch = tabLine.match(/(?:\briff\s*|\br\.?\s*)([1-3])\b/i);
                              return <span key={tabLineIndex} data-riff={riffMatch?.[1]}>{tabLine}{tabLineIndex < tabLines.length - 1 ? '\n' : ''}</span>;
                            })}</pre>
                          );
                        })}
                      </section>
                    );
                  })
                )}
              </div>
            )}
          </aside>
        </Rnd>
      )}
    </article>
  );
}