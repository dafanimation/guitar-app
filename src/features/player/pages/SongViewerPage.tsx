/** Split-view song page with an independent tablature and lyrics layout. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Section, Song } from '@/types/song';
import { ChordLine } from '@/features/player/components/ChordLine';
import { useSettings } from '@/features/settings/SettingsContext';
import { useMicrophone } from '@/features/practice/hooks/useMicrophone';
import { useChordDetector } from '@/features/player/hooks/useChordDetector';
import { useSongSync } from '@/features/player/hooks/useSongSync';
import { flattenChords } from '@/features/player/utils/sequencer';
import { ChordDiagram } from '@/features/chords/components/ChordDiagram';
import { normalizeLyricText, useVoiceSync } from '@/features/player/hooks/useVoiceSync';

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
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const [manualAutoScroll, setManualAutoScroll] = useState(false);
  const [manualScrollSpeed, setManualScrollSpeed] = useState(30);
  const { showTabs, showChordBank, chordBankPosition } = useSettings();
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
      }
    }).catch((error: unknown) => {
      console.error('No se pudo cargar la canción', error);
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!playMode || !song || manualAutoScroll) return;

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

    const frame = requestAnimationFrame(() => {
      const activeLine = lineRefs.current[targetIndex];
      const container = scrollContainerRef.current;
      if (activeLine && container) {
        const containerHeight = container.clientHeight;
        const containerRect = container.getBoundingClientRect();
        const lineRect = activeLine.getBoundingClientRect();
        const lineTop = container.scrollTop + (lineRect.top - containerRect.top);
        const lineHeight = activeLine.clientHeight;

        container.scrollTo({
          top: lineTop - (containerHeight / 2) + (lineHeight / 2),
          behavior: 'smooth',
        });
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [manualAutoScroll, playMode, song, sync.activeSectionIndex, sync.activeLineIndex]);

  useEffect(() => {
    if (!playMode || !manualAutoScroll) return;

    const interval = window.setInterval(() => {
      const container = scrollContainerRef.current;
      if (container) container.scrollTop += manualScrollSpeed / 60;
    }, 1000 / 60);

    return () => window.clearInterval(interval);
  }, [manualAutoScroll, manualScrollSpeed, playMode]);

  useEffect(() => {
    if (!playMode) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        sync.advanceManual();
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        sync.retreatManual();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playMode, sync]);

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
        sync.advanceManual();
      }
    } else {
      karaokeCandidateRef.current = 0;
    }
  }, [karaokeMode, song, sync, voice.transcript]);

  if (loading) {
    return <section className="viewer-state"><p>Cargando canción…</p></section>;
  }

  if (!song) {
    return (
      <section className="viewer-state">
        <h1>Canción no encontrada</h1>
        <Link to="/library">Volver a la biblioteca</Link>
      </section>
    );
  }

  const tabSections = song.sections.filter(isTabSection);
  const hasTabs = song.sections.some((section) =>
    section.lines.some((line) => line.tab.length > 0),
  );
  const effectiveShowTabs = showTabs && hasTabs;

  const getLyricLineIndex = (targetSectionIndex: number, targetLineIndex: number): number => {
    let globalIndex = 0;
    for (let sectionIndex = 0; sectionIndex < song.sections.length; sectionIndex += 1) {
      const section = song.sections[sectionIndex];
      for (let lineIndex = 0; lineIndex < section.lines.length; lineIndex += 1) {
        if (section.lines[lineIndex].tab.length > 0) continue;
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
      voice.stopListening();
      microphone.stopCapture();
      return;
    }
    setPlayMode(true);
    void microphone.startCapture();
  };

  const songChords = Array.from(new Set(expectedChords.map((item) => item.chord)));
  const detectedNotes = detectedNoteNames.join(', ');

  return (
    <article className="song-viewer">
      <header className="song-header">
        <Link className="back-link" to="/library" aria-label="Volver a la biblioteca">← Biblioteca</Link>
        <div className="song-heading">
          <h1>{song.title}</h1>
          <p>{song.artist || 'Artista desconocido'} <span>· Tono {song.key || '—'}</span></p>
        </div>
        <div className="viewer-header-actions">
          <label className="guide-toggle">
            <input type="checkbox" checked={showGuides} onChange={(event) => setShowGuides(event.target.checked)} />
            Mostrar guías
          </label>
          <button type="button" className={playMode ? 'play-mode-button active' : 'play-mode-button'} onClick={togglePlayMode} aria-pressed={playMode}>
            🎤 Modo Play (Beta)
          </button>
        </div>
      </header>

      {playMode && (
        <aside className="play-feedback" aria-live="polite">
          <div><span>Detectado</span><strong>{detection.detectedChord || '—'}</strong></div>
          <div><span>Esperado</span><strong>{expectedChords[sync.activeChordIndex]?.chord ?? '—'}</strong></div>
          <div className="play-confidence" title={`Confianza ${Math.round(detection.confidence * 100)}%`}>
            <span style={{ width: `${Math.round(detection.confidence * 100)}%` }} />
          </div>
          <div className="play-energy" title={`Energía ${Math.round(detection.energy * 100)}%`}>
            <span>Energía</span>
            <div><i style={{ width: `${Math.round(detection.energy * 100)}%` }} /></div>
          </div>
          <p className="play-notes">
            {detectedNotes
              ? `Escuchando: ${detectedNotes}`
              : `Esperando a que suene ${expectedChords[sync.activeChordIndex]?.chord ?? 'el acorde'}...`}
          </p>
          {microphone.error && <p className="play-error">{microphone.error} Puede continuar manualmente.</p>}
          <div className="play-fallback-controls">
            <button type="button" onClick={sync.retreatManual}>↑ Línea anterior</button>
            <button type="button" onClick={sync.advanceManual}>↓ Siguiente línea</button>
          </div>
          <div className="manual-scroll-controls">
            <button
              type="button"
              className={manualAutoScroll ? 'manual-scroll-button active' : 'manual-scroll-button'}
              onClick={() => setManualAutoScroll((active) => !active)}
              aria-pressed={manualAutoScroll}
            >
              {manualAutoScroll ? '■ Detener auto-scroll' : '▶ Auto-scroll manual'}
            </button>
            <label>
              <span>Velocidad: {manualScrollSpeed} px/s</span>
              <input
                type="range"
                min="10"
                max="120"
                step="5"
                value={manualScrollSpeed}
                onChange={(event) => setManualScrollSpeed(Number(event.target.value))}
              />
            </label>
          </div>
        </aside>
      )}

      {showChordBank && chordBankPosition === 'top' && (
        <aside className="chord-bank chord-bank-top" aria-label="Banco de acordes">
          {songChords.map((chord) => (
            <ChordDiagram
              key={chord}
              name={chord}
              highlighted={selectedChord === chord || expectedChords[sync.activeChordIndex]?.chord === chord}
            />
          ))}
        </aside>
      )}

      <div
        className={[
          effectiveShowTabs ? 'split-view' : 'split-view split-view-no-tabs',
          showChordBank && chordBankPosition === 'right' ? 'split-view-with-chord-bank' : '',
          showChordBank && chordBankPosition === 'top' ? 'split-view-with-top-bank' : '',
        ].filter(Boolean).join(' ')}
      >
        {effectiveShowTabs ? (
          <aside className="tabs-column" aria-label="Tablaturas">
            <div className="column-label">Tablaturas</div>
            {tabSections.length === 0 ? (
              <p className="column-empty">Esta canción no contiene tablaturas.</p>
            ) : (
              tabSections.map((section) => (
                <section className="tab-section" key={`${section.type}-${section.label}`}>
                  <h2>{section.label}</h2>
                  {section.lines
                    .filter((line) => line.tab.length > 0)
                    .map((line, lineIndex) => (
                      <pre className="tab-block" key={lineIndex}>{line.tab.join('\n')}</pre>
                    ))}
                </section>
              ))
            )}
          </aside>
        ) : null}

        <section
          ref={scrollContainerRef}
          className={`lyrics-column${showGuides ? ' show-guides' : ''}`}
          aria-label="Letra y acordes"
        >
          {song.sections.map((section, sectionIndex) => (
            <section className="song-section" key={`${section.type}-${section.label}`}>
              <div className="section-heading"><span>{section.type}</span><h2>{section.label}</h2></div>
              <div className="section-lines">
                {section.lines.map((line, lineIndex) =>
                  line.tab.length > 0 ? null : (
                    <div
                      className={playMode && sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex ? 'lyric-line-active' : 'lyric-line'}
                      ref={(element) => {
                        lineRefs.current[getLyricLineIndex(sectionIndex, lineIndex)] = element;
                      }}
                      key={lineIndex}
                    >
                      <ChordLine
                        line={line}
                        isActive={sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex}
                        onChordClick={(chord) => setSelectedChord(chord)}
                        matchedChord={sync.lastMatchedChord}
                        sungWords={sungWords}
                      />
                      {playMode && sectionIndex === sync.activeSectionIndex && lineIndex === sync.activeLineIndex && (
                        <>
                          <span className="play-progress-cursor" aria-hidden="true" />
                          <span className="play-progress-marker" aria-hidden="true">▶</span>
                        </>
                      )}
                    </div>
                  ),
                )}
              </div>
            </section>
          ))}
        </section>
        {showChordBank && chordBankPosition === 'right' && (
          <aside className="chord-bank chord-bank-right" aria-label="Banco de acordes">
            {songChords.map((chord) => (
              <ChordDiagram
                key={chord}
                name={chord}
                highlighted={selectedChord === chord || expectedChords[sync.activeChordIndex]?.chord === chord}
              />
            ))}
          </aside>
        )}
      </div>

      <label className="karaoke-toggle">
        <span>Karaoke por voz</span>
        <input
          type="checkbox"
          checked={karaokeMode}
          onChange={(event) => {
            const enabled = event.target.checked;
            setKaraokeMode(enabled);
            if (enabled) voice.startListening();
            else voice.stopListening();
          }}
          role="switch"
        />
      </label>
      {karaokeMode && (
        <p className="voice-status">
          {voice.error ?? (voice.isListening ? 'Voz escuchando…' : 'Iniciando voz…')}
          {voice.transcript && <span>Transcripción: {voice.transcript}</span>}
        </p>
      )}
    </article>
  );
}
