/** Split-view song page with an independent tablature and lyrics layout. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Section, Song } from '@/types/song';
import { ChordLine } from '@/features/player/components/ChordLine';
import { useSettings } from '@/features/settings/SettingsContext';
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

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 768px)').matches);
  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 768px)');
    const handleChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    setIsMobile(mediaQuery.matches);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);
  return isMobile;
}

function isTabSection(section: Section): boolean {
  return section.type === 'tab' || section.type === 'intro' || section.lines.some((line) => line.tab.length > 0);
}
export function SongViewerPage() {
  const { id } = useParams<{ id: string }>();
  const [song, setSong] = useState<Song | null>(null);
  const [loading, setLoading] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [playMode, setPlayMode] = useState(false);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [karaokeMode, setKaraokeMode] = useState(false);
  const [sungWords, setSungWords] = useState<string[]>([]);
  const karaokeCandidateRef = useRef<number>(0);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tabBlockRefs = useRef<(HTMLElement | null)[]>([]);
  const tabsContainerRef = useRef<HTMLElement | null>(null);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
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
  const [playPosition, setPlayPosition] = useState(() => ({
    x: Math.max(16, window.innerWidth - 350),
    y: Math.max(80, window.innerHeight - 500),
  }));
  const [tabsPosition, setTabsPosition] = useState({ x: 24, y: 112 });
  const [chordBankPositionState, setChordBankPositionState] = useState(() => ({ x: Math.max(16, window.innerWidth - 280), y: 112 }));
  const [activeWindow, setActiveWindow] = useState<'play' | 'chords' | 'tabs' | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const {
    showTabs,
    showChordBank,
    chordBankPosition,
    playLayout,
    playShowSpectrum,
    playShowMetronome,
    playShowAutoScroll,
    playShowNav,
    compactToolbar,
    setPlayLayout,
  } = useSettings();
  const microphone = useMicrophone();
  const voice = useVoiceSync();
  const expectedChords = useMemo(() => (song ? flattenChords(song) : []), [song]);
  const detection = useChordDetector(microphone.analyser, playMode && microphone.isCapturing);
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const maxChroma = Math.max(...detection.chroma, 0);
  const detectedNoteNames = detection.chroma
    .map((value, index) => ({ note: noteNames[index], value }))
    .filter((item) => item.value >= maxChroma * 0.58)
    .sort((a, b) => b.value - a.value)
    .slice(0, 4)
    .map((item) => item.note);
  const sync = useSongSync(
    expectedChords,
    detection.detectedChord,
    detection.confidence,
    playMode && microphone.isCapturing,
    detectedNoteNames,
  );
  const { advanceManual, retreatManual } = sync;
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [mobileHeaderMenuOpen, setMobileHeaderMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (!id) {
      setLoading(false);
      return;
    }
    void db.songs.get(id).then((storedSong) => {
      if (active) {
        setSong(storedSong ?? null);
        setLoading(false);
        if (storedSong?.bpm) setBpm(Math.min(240, Math.max(40, storedSong.bpm)));
      }
    }).catch((error: unknown) => {
      console.error('No se pudo cargar la canción', error);
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [id]);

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
        if (sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex) targetIndex = globalLineIndex;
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

  useEffect(() => {
    if (!playMode || !manualAutoScroll) return;

    if (syncScrollWithBpm) {
      const safeBpm = Math.min(240, Math.max(40, bpm));
      const interval = window.setInterval(() => advanceManual(), (60000 / safeBpm) * 4);
      return () => window.clearInterval(interval);
    }

    let frameId = 0;
    let previousTime = performance.now();
    const scrollByVelocity = (now: number) => {
      const deltaSeconds = Math.max(0, (now - previousTime) / 1000);
      previousTime = now;
      const deltaPx = manualScrollSpeed * deltaSeconds;
      const container = scrollContainerRef.current;
      if (container) container.scrollTop += deltaPx;
      else window.scrollBy({ top: deltaPx, behavior: 'auto' });
      frameId = requestAnimationFrame(scrollByVelocity);
    };

    frameId = requestAnimationFrame(scrollByVelocity);
    return () => cancelAnimationFrame(frameId);
  }, [manualAutoScroll, manualScrollSpeed, playMode, syncScrollWithBpm, advanceManual, bpm]);

  useEffect(() => {
    if (!playMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); advanceManual(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); retreatManual(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playMode, advanceManual, retreatManual]);

  useEffect(() => {
    if (!karaokeMode || !song || !voice.transcript) {
      setSungWords([]);
      karaokeCandidateRef.current = 0;
      return;
    }
    const activeSection = song.sections[sync.activeSectionIndex];
    const activeLine = activeSection?.lines[sync.activeLineIndex];
    if (!activeLine?.text) return;

    const lineWords = normalizeLyricText(activeLine.text).split(' ').filter(Boolean);
    const transcriptWords = normalizeLyricText(voice.transcript).split(' ').filter(Boolean);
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
  }, [advanceManual, karaokeMode, song, sync.activeLineIndex, sync.activeSectionIndex, voice.transcript]);

  const updateBpm = (nextBpm: number) => {
    const safeBpm = Math.min(240, Math.max(40, nextBpm));
    setBpm(safeBpm);
    if (!song) return;

    const updated = {
      ...song,
      bpm: safeBpm,
      updatedAt: Date.now(),
      syncState: 'dirty' as const,
    };
    setSong(updated);
    void db.songs.put(updated).catch((error: unknown) => {
      console.error('No se pudo guardar el BPM', error);
    });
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
      if (average > 250 && average < 1500) {
        updateBpm(Math.round(60000 / average));
      }
    }
    if (taps.length > 5) tapTimesRef.current = taps.slice(-5);
  };

  const snapToEdges = (data: DraggableData): { x: number; y: number } => {
    let x = data.x;
    let y = data.y;

    if (x < 50) x = 0;
    if (x + data.node.offsetWidth > window.innerWidth - 50) {
      x = Math.max(0, window.innerWidth - data.node.offsetWidth);
    }
    if (y < 50) y = 0;
    if (y + data.node.offsetHeight > window.innerHeight - 50) {
      y = Math.max(0, window.innerHeight - data.node.offsetHeight);
    }

    return { x, y };
  };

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
        if (sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex) targetIndex = globalLineIndex;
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

  useEffect(() => {
    if (!playMode || !manualAutoScroll) return;

    if (syncScrollWithBpm) {
      const safeBpm = Math.min(240, Math.max(40, bpm));
      const interval = window.setInterval(() => advanceManual(), (60000 / safeBpm) * 4);
      return () => window.clearInterval(interval);
    }

    let frameId = 0;
    let previousTime = performance.now();
    const scrollByVelocity = (now: number) => {
      const deltaSeconds = Math.max(0, (now - previousTime) / 1000);
      previousTime = now;
      const deltaPx = manualScrollSpeed * deltaSeconds;
      const container = scrollContainerRef.current;
      if (container) container.scrollTop += deltaPx;
      else window.scrollBy({ top: deltaPx, behavior: 'auto' });
      frameId = requestAnimationFrame(scrollByVelocity);
    };

    frameId = requestAnimationFrame(scrollByVelocity);
    return () => cancelAnimationFrame(frameId);
  }, [manualAutoScroll, manualScrollSpeed, playMode, syncScrollWithBpm, advanceManual, bpm]);

  useEffect(() => {
    if (!playMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); advanceManual(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); retreatManual(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playMode, advanceManual, retreatManual]);

  useEffect(() => {
    if (!karaokeMode || !song || !voice.transcript) {
      setSungWords([]);
      karaokeCandidateRef.current = 0;
      return;
    }
    const activeSection = song.sections[sync.activeSectionIndex];
    const activeLine = activeSection?.lines[sync.activeLineIndex];
    if (!activeLine?.text) return;

    const lineWords = normalizeLyricText(activeLine.text).split(' ').filter(Boolean);
    const transcriptWords = normalizeLyricText(voice.transcript).split(' ').filter(Boolean);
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
  }, [advanceManual, karaokeMode, song, sync.activeLineIndex, sync.activeSectionIndex, voice.transcript]);

  useEffect(() => {
    if (!playMode || !song) {
      tabBlockRefs.current.forEach((block) => block?.classList.remove('tab-section-active'));
      return;
    }

    const activeSection = song.sections[sync.activeSectionIndex];
    if (!activeSection) return;

    const activeLine = activeSection.lines[sync.activeLineIndex];
    const annotation = activeLine?.annotation?.toLowerCase() ?? '';
    const riffMatch = annotation.match(/(?:riff|r\.?\s*)([123])/i);

    tabBlockRefs.current.forEach((block) => {
      const sectionIndex = Number(block?.dataset.sectionIndex ?? -1);
      const matchesSection = sectionIndex === sync.activeSectionIndex;
      block?.classList.toggle('tab-section-active', matchesSection);
      if (matchesSection) {
        block?.querySelectorAll('[data-riff]').forEach((riffElement) => {
          const riffNumber = riffElement.getAttribute('data-riff');
          riffElement.classList.toggle('tab-riff-active', Boolean(riffMatch && riffNumber === riffMatch[1]));
        });
      }
    });

    const activeTabBlock = tabBlockRefs.current.find((block) => Number(block?.dataset.sectionIndex ?? -1) === sync.activeSectionIndex);
    activeTabBlock?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [playMode, song, sync.activeSectionIndex, sync.activeLineIndex]);

  const [tabsSize, setTabsSize] = useState({ width: 420, height: 500 });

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

  const togglePlayMode = () => {
    if (playMode) {
      setPlayMode(false);
      setKaraokeMode(false);
      setManualAutoScroll(false);
      setMetronomePlaying(false);
      setSyncScrollWithBpm(false);
      lineRefs.current.forEach((line) => line?.style.setProperty('--line-progress', '0'));
      voice.stopListening();
      microphone.stopCapture();
      return;
    }
    setPlayMode(true);
    void microphone.startCapture();
  };

  const songChords = Array.from(new Set(expectedChords.map((item) => item.chord)));

  return (
    <article className="song-viewer" lang="es">
      <header className={`song-header${isMobile ? ' song-header-mobile' : ''}`}>
        {isMobile ? (
          <>
            <IconButton icon="≡" tooltip="Menú del visor" pressed={mobileHeaderMenuOpen} variant={mobileHeaderMenuOpen ? 'active' : 'default'} onClick={() => setMobileHeaderMenuOpen((open) => !open)} className="mobile-header-menu" />
            <div className="song-heading"><h1 title={song.title}>{song.title}</h1></div>
            <IconButton icon="🎸" tooltip="Modo Play" pressed={playMode} variant={playMode ? 'active' : 'default'} onClick={togglePlayMode} className="mobile-play-button" />
            {mobileHeaderMenuOpen && (
              <div className="mobile-header-dropdown">
                <button type="button" onClick={() => navigate('/library')}>⬅️ Volver</button>
                <button type="button" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}/edit`)}>✏️ Editar</button>
                <label className="guide-toggle"><input type="checkbox" checked={showGuides} onChange={(event) => setShowGuides(event.target.checked)} />Mostrar guías</label>
              </div>
            )}
          </>
        ) : (
          <>
            <Link className="back-link" to="/library" aria-label="Volver a la biblioteca">← Biblioteca</Link>
            <div className="song-heading"><h1>{song.title}</h1><p>{song.artist || 'Artista desconocido'} <span>· Tono {song.key || '—'}</span></p></div>
            <div className="viewer-header-actions">
              {compactToolbar ? <IconButton icon="←" tooltip="Volver a la biblioteca" onClick={() => navigate('/library')} /> : <button type="button" className="viewer-secondary-button" onClick={() => navigate('/library')}>Volver</button>}
              {compactToolbar ? <IconButton icon="✏️" tooltip="Editar canción" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}/edit`)} /> : <button type="button" className="viewer-secondary-button" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}/edit`)}>Editar</button>}
              {compactToolbar ? <IconButton icon="≡" tooltip="Mostrar guías" pressed={showGuides} variant={showGuides ? 'active' : 'default'} onClick={() => setShowGuides((visible) => !visible)} /> : <label className="guide-toggle"><input type="checkbox" checked={showGuides} onChange={(event) => setShowGuides(event.target.checked)} />Mostrar guías</label>}
              {compactToolbar ? <IconButton icon="🎸" tooltip="Modo Play" pressed={playMode} variant={playMode ? 'active' : 'default'} onClick={togglePlayMode} /> : <button type="button" className={playMode ? 'play-mode-button active' : 'play-mode-button'} onClick={togglePlayMode} aria-pressed={playMode}>Modo Play</button>}
            </div>
          </>
        )}
      </header>

      {playMode && (isMobile ? (
        <>
          <div className="play-mini-bar">
            <div className="play-mini-spectrum"><span /><span /><span /><span /></div>
            <div className="play-mini-status">
              {microphone.error || !window.isSecureContext ? <strong>🎤 Requiere HTTPS · Manual</strong> : <><strong>Esperado: {expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong><span>Detectado: {detection.detectedChord || '—'}</span></>}
            </div>
            <div className="play-mini-actions">
              <IconButton icon={metronomePlaying ? 'Ⅱ' : '▶'} tooltip="Metrónomo" pressed={metronomePlaying} variant={metronomePlaying ? 'active' : 'default'} onClick={() => setMetronomePlaying((playing) => !playing)} />
              <IconButton icon="Tap" tooltip="Tap tempo" onClick={handleTapTempo} />
              <IconButton icon={playSheetOpen ? '⌄' : '⌃'} tooltip={playSheetOpen ? 'Cerrar controles' : 'Ampliar controles'} pressed={playSheetOpen} onClick={() => setPlaySheetOpen((open) => !open)} />
            </div>
          </div>
          {playSheetOpen && (
            <div className="play-mobile-expanded" role="dialog" aria-label="Controles de Modo Play">
              <button type="button" className="play-sheet-handle" onClick={() => setPlaySheetOpen(false)}><span /></button>
              <aside className="play-feedback play-bottom-sheet-content">
                <div><span>Detectado</span><strong>{detection.detectedChord || '—'}</strong></div>
                <div><span>Esperado</span><strong>{expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong></div>
                {playShowNav && <div className="play-fallback-controls"><IconButton icon="↑" tooltip="Línea anterior" onClick={retreatManual} /><IconButton icon="↓" tooltip="Siguiente línea" onClick={advanceManual} /></div>}
                {playShowAutoScroll && <div className="manual-scroll-controls"><IconButton icon={manualAutoScroll ? '⏸' : '▶'} tooltip="Auto-scroll" pressed={manualAutoScroll} variant={manualAutoScroll ? 'active' : 'default'} onClick={() => setManualAutoScroll((active) => !active)} /><label><span>Velocidad: {manualScrollSpeed} px/s</span><input type="range" min="10" max="120" step="5" value={manualScrollSpeed} onChange={(event) => setManualScrollSpeed(Number(event.target.value))} /></label></div>}
                {playShowMetronome && <section className="play-metronome"><strong>Metrónomo</strong><label className="play-bpm-control"><span>BPM</span><input type="number" min="40" max="240" value={bpm} onChange={(event) => updateBpm(Number(event.target.value))} /></label><Metronome bpm={bpm} isPlaying={metronomePlaying} muted={metronomeMuted} /></section>}
              </aside>
            </div>
          )}
        </>
      ) : (
        <Rnd
          default={{ x: 16, y: Math.max(112, window.innerHeight - 520), width: 320, height: playWindowMinimized ? 48 : 450 }}
          minWidth={260}
          minHeight={180}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          enableResizing={playWindowMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          size={playWindowMinimized ? { width: 300, height: 48 } : undefined}
          className="floating-window floating-play-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md"
          position={playPosition}
          onDragStop={(_event, data) => setPlayPosition(snapToEdges(data))}
          style={{ zIndex: activeWindow === 'play' ? 60 : 50 }}
          onMouseDown={() => setActiveWindow('play')}
          onFocus={() => setActiveWindow('play')}
        >
          <aside className={`play-feedback play-layout-${playLayout} w-full h-full flex flex-col min-w-0 overflow-hidden`}>
            <header className="window-drag-handle sticky top-0 z-10 cursor-move select-none bg-[var(--surface-color)] border-b px-3 py-1.5 flex items-center justify-between">
              <strong><GripHorizontal size={16} aria-hidden="true" />Modo Play</strong>
              <div className="flex items-center gap-1">
                <IconButton icon={playLayout === 'simple' ? '⇱' : '⊞'} tooltip={playLayout === 'simple' ? 'Usar vista columnas' : 'Usar vista simple'} onClick={() => setPlayLayout(playLayout === 'simple' ? 'columns' : 'simple')} />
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
                    <div><span>Detectado</span><strong>{detection.detectedChord || '—'}</strong></div>
                    <div><span>Esperado</span><strong>{expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong></div>
                    {playShowSpectrum && <><div className="play-confidence"><span style={{ width: `${Math.round(detection.confidence * 100)}%` }} /></div><div className="play-energy"><span>Energía</span><div><i style={{ width: `${Math.round(detection.energy * 100)}%` }} /></div></div>{microphone.analyser && <AudioSpectrum analyser={microphone.analyser} />}</>}
                    {playShowNav && <div className="play-fallback-controls"><IconButton icon="↑" tooltip="Línea anterior" onClick={retreatManual} /><IconButton icon="↓" tooltip="Siguiente línea" onClick={advanceManual} /></div>}
                    {playShowAutoScroll && <div className="manual-scroll-controls"><IconButton icon={manualAutoScroll ? '⏸' : '▶'} tooltip="Auto-scroll" pressed={manualAutoScroll} variant={manualAutoScroll ? 'active' : 'default'} onClick={() => setManualAutoScroll((active) => !active)} /><label><span>Velocidad: {manualScrollSpeed} px/s</span><input type="range" min="10" max="120" step="5" value={manualScrollSpeed} onChange={(event) => setManualScrollSpeed(Number(event.target.value))} /></label><label className="bpm-sync-toggle"><input type="checkbox" checked={syncScrollWithBpm} onChange={(event) => { setSyncScrollWithBpm(event.target.checked); if (event.target.checked) setManualAutoScroll(true); }} /><span title="Sincronizar scroll con BPM">⏱️ BPM</span></label></div>}
                    {playShowMetronome && <section className="play-metronome"><strong>Metrónomo</strong><div className="metronome-actions"><IconButton icon={metronomeMuted ? '🔇' : '🔊'} tooltip="Silenciar" onClick={() => setMetronomeMuted((muted) => !muted)} /><IconButton icon="Tap" tooltip="Tap tempo" onClick={handleTapTempo} /><IconButton icon={metronomePlaying ? 'Ⅱ' : '▶'} tooltip="Metrónomo" pressed={metronomePlaying} variant={metronomePlaying ? 'active' : 'default'} onClick={() => setMetronomePlaying((playing) => !playing)} /></div><label className="play-bpm-control"><span>BPM</span><input type="number" min="40" max="240" value={bpm} onChange={(event) => updateBpm(Number(event.target.value))} /></label><Metronome bpm={bpm} isPlaying={metronomePlaying} muted={metronomeMuted} /></section>}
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

      {showChordBank && chordBankPosition === 'right' && !isMobile && (
        <Rnd
          default={{ x: Math.max(16, window.innerWidth - 280), y: 112, width: chordBankMinimized ? 180 : 300, height: chordBankMinimized ? 40 : 420 }}
          position={chordBankPositionState}
          onDragStop={(_event, data) => setChordBankPositionState(snapToEdges(data))}
          style={{ zIndex: activeWindow === 'chords' ? 50 : 40 }}
          onMouseDown={() => setActiveWindow('chords')}
          onFocus={() => setActiveWindow('chords')}
          minWidth={260}
          minHeight={180}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          enableResizing={chordBankMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          className="floating-window floating-chord-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md"
        >
          <ChordBank chords={songChords} selectedChord={selectedChord} activeChord={expectedChords[sync.activeChordIndex]?.chord ?? null} minimized={chordBankMinimized} onMinimize={() => setChordBankMinimized((minimized) => !minimized)} title="Banco" dragHandle />
        </Rnd>
      )}

      {showChordBank && chordBankPosition === 'right' && isMobile && <ChordBank chords={songChords} selectedChord={selectedChord} activeChord={expectedChords[sync.activeChordIndex]?.chord ?? null} title="Banco" mobile />}

      {effectiveShowTabs && (
        <Rnd
          default={{ x: 24, y: 112, width: tabsWindowMinimized ? 180 : 420, height: tabsWindowMinimized ? 40 : 500 }}
          minWidth={260}
          minHeight={40}
          bounds="window"
          dragHandleClassName="window-drag-handle"
          enableResizing={tabsWindowMinimized ? false : { top: true, right: true, bottom: true, left: true, topRight: true, bottomRight: true, bottomLeft: true, topLeft: true }}
          size={tabsWindowMinimized ? { width: 180, height: 40 } : tabsSize}
          onResizeStop={(_event, _direction, ref) => setTabsSize({ width: ref.offsetWidth, height: ref.offsetHeight })}
          disableResizing={tabsWindowMinimized}
          className="floating-window floating-tabs-window border border-amber-500/40 rounded-xl shadow-xl bg-[var(--surface-color)] backdrop-blur-md"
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
                    const sectionIndex = song.sections.findIndex((candidate) => candidate.label === section.label);
                    return (
                      <section
                        className="tab-section"
                        key={`${section.type}-${section.label}`}
                        ref={(element) => { tabBlockRefs.current[sectionIndex] = element; }}
                        data-section-index={sectionIndex}
                        data-section-label={section.label}
                      >
                        <h2>{section.label}</h2>
                        {section.lines.filter((line) => line.tab.length > 0).map((line, lineIndex) => {
                          const riffMatch = line.tab.join('\n').match(/(?:riff|r\.?)\s*([123])/i);
                          return (

                            <pre className="tab-block max-w-full overflow-x-auto whitespace-pre font-mono" key={lineIndex} data-riff={riffMatch?.[1]}>{line.tab.join('\n')}</pre>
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