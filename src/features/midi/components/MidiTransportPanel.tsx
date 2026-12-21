// ============================================================================
// Panel de transporte MIDI
//   · Tiempo + volumen máster + mute + compás/tiempo
//   · BPM dual (Canción vs MIDI) con check "Ajustar MIDI"
//   · Check "Sync manual (anclas)" + anclas
//   · Slider de offset de latencia
//   · Grid de compases (con playhead visual ajustado por offset)
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { MidiBarGrid } from './MidiBarGrid';
import type { MidiPlayerApi } from '@/features/midi/audio/useMidiPlayer';
import type { SyncAnchor } from '@/features/midi/audio/syncAnchors';

interface MidiTransportPanelProps {
  // Player & song
  midiPlayer: MidiPlayerApi;
  songId: string;
  songBpm: number;
  onSongBpmChange: (bpm: number) => void;

  // Chords for display
  totalChords: number;
  currentChordIndex?: number;
  chordLabels?: string[];

  // Sync
  syncMode: 'auto' | 'manual';
  onSyncModeChange: (mode: 'auto' | 'manual') => void;
  anchors: SyncAnchor[];
  onAnchorsChange: (next: SyncAnchor[]) => void;
  onAddAnchorHere: () => void;
  onClearAnchors: () => void;

  // Tempo
  tempoScale: number;
  onTempoScaleChange: (scale: number) => void;

  // Offset de latencia (ms)
  offsetMs: number;
  onOffsetChange: (ms: number) => void;

  /** Abre el wizard de calibración de offset. */
  onOpenOffsetWizard?: () => void;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function fmtOffset(ms: number): string {
  if (Math.abs(ms) < 1) return '0 ms';
  return `${ms > 0 ? '+' : ''}${Math.round(ms)} ms`;
}

export function MidiTransportPanel({
  midiPlayer,
  songBpm,
  onSongBpmChange,
  totalChords,
  currentChordIndex,
  chordLabels,
  syncMode,
  onSyncModeChange,
  anchors,
  onAnchorsChange,
  onAddAnchorHere,
  onClearAnchors,
  tempoScale,
  onTempoScaleChange,
  offsetMs,
  onOffsetChange,
  onOpenOffsetWizard,
}: MidiTransportPanelProps) {
  const duration = midiPlayer.duration || 0;
  const isLoaded = midiPlayer.isLoaded;

  // ── Tiempo visual (con offset aplicado) ─────────────────────────────
  // offsetMs > 0 = "el audio llega tarde" → adelantar visuals
  const visualTime = useMemo(() => {
    if (!isLoaded) return 0;
    const t = midiPlayer.currentTime - offsetMs / 1000;
    return Math.max(0, Math.min(duration || 0, t));
  }, [isLoaded, midiPlayer.currentTime, duration, offsetMs]);

  // ── Volumen máster ──────────────────────────────────────────────────
  const [volumeLocal, setVolumeLocal] = useState<number>(() =>
    typeof midiPlayer.volume === 'number' ? midiPlayer.volume : 0.8,
  );
  const lastNonZeroRef = useRef<number>(volumeLocal > 0 ? volumeLocal : 0.8);

  useEffect(() => {
    if (isLoaded) midiPlayer.setVolume(volumeLocal);
  }, [isLoaded, volumeLocal, midiPlayer]);

  const handleVolumeChange = (v: number) => {
    const safe = clamp(v, 0, 1);
    setVolumeLocal(safe);
    if (safe > 0) lastNonZeroRef.current = safe;
  };

  const handleToggleMute = () => {
    if (volumeLocal > 0) {
      lastNonZeroRef.current = volumeLocal;
      setVolumeLocal(0);
    } else {
      setVolumeLocal(lastNonZeroRef.current || 0.8);
    }
  };

  // ── BPM dual ────────────────────────────────────────────────────────
  const baseBpm = midiPlayer.baseBpm > 0 ? midiPlayer.baseBpm : 0;
  const effectiveMidiBpm = baseBpm > 0 ? baseBpm * tempoScale : 0;
  const canAdjustMidi = baseBpm > 0;

  const [adjustTarget, setAdjustTarget] = useState<'song' | 'midi'>('song');

  useEffect(() => {
    if (!canAdjustMidi && adjustTarget === 'midi') setAdjustTarget('song');
  }, [canAdjustMidi, adjustTarget]);

  const selectedBpm =
    adjustTarget === 'midi' ? (effectiveMidiBpm || songBpm || 120) : songBpm || 120;
  const sliderValue = clamp(selectedBpm, 40, 240);

  const handleBpmSlider = (v: number) => {
    const safe = clamp(v, 40, 240);
    if (adjustTarget === 'midi') {
      if (!canAdjustMidi) return;
      const nextScale = clamp(safe / baseBpm, 0.25, 4);
      onTempoScaleChange(nextScale);
    } else {
      onSongBpmChange(safe);
    }
  };

  // ── Compás/tiempo ───────────────────────────────────────────────────
  const barBeat = useMemo(() => {
    if (!isLoaded) return null;
    try {
      return midiPlayer.getBarBeat(visualTime);
    } catch {
      return null;
    }
  }, [isLoaded, midiPlayer, visualTime]);

  // ── Anclas ──────────────────────────────────────────────────────────
  const sortedAnchors = useMemo(
    () => [...anchors].sort((a, b) => a.t - b.t),
    [anchors],
  );

  const removeAnchor = (anchor: SyncAnchor) => {
    onAnchorsChange(anchors.filter((a) => a !== anchor));
  };

  const currentChordLabel =
    typeof currentChordIndex === 'number'
      ? chordLabels?.[currentChordIndex] ?? `#${currentChordIndex + 1}`
      : undefined;

  return (
    <section className="midi-transport" aria-label="Transporte MIDI">
      {/* Fila 1: tiempo + volumen + mute + compás */}
      <div className="midi-transport-row">
        <span className="midi-transport-readout">
          <strong>{fmtTime(visualTime)}</strong> / {fmtTime(duration)}
          {!isLoaded ? ' · sin MIDI' : ''}
        </span>
        <button
          type="button"
          className="midi-transport-mute"
          onClick={handleToggleMute}
          disabled={!isLoaded}
          title={volumeLocal > 0 ? 'Silenciar MIDI' : 'Activar sonido MIDI'}
        >
          {volumeLocal > 0 ? '🔊' : '🔇'}
        </button>
        <input
          className="midi-transport-slider"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volumeLocal}
          onChange={(e) => handleVolumeChange(Number(e.target.value))}
          disabled={!isLoaded}
          aria-label="Volumen máster del MIDI"
          title="Volumen máster"
        />
        {barBeat && (
          <span className="midi-transport-readout">
            Compás <strong>{barBeat.bar}</strong>
            {typeof barBeat.beat === 'number' ? ` · Tiempo ${barBeat.beat}` : ''}
          </span>
        )}
      </div>

      {/* Fila 2: BPM dual + slider */}
      <div className="midi-transport-row">
        <div className="midi-transport-bpm">
          <span>
            Canción <strong>{songBpm}</strong> BPM
          </span>
          <span>·</span>
          <span>
            MIDI{' '}
            <strong>{effectiveMidiBpm > 0 ? Math.round(effectiveMidiBpm) : '—'}</strong>{' '}
            BPM
            {baseBpm > 0 ? ` (x${tempoScale.toFixed(2)})` : ''}
          </span>
        </div>
        {baseBpm > 0 && Math.abs(tempoScale - 1) > 0.005 && (
          <button
            type="button"
            className="midi-transport-reset"
            onClick={() => onTempoScaleChange(1)}
            title="Resetear escala de tempo del MIDI a x1.00"
          >
            x1
          </button>
        )}
      </div>
      <div className="midi-transport-row">
        <label
          className="midi-transport-toggle"
          title="Si está desmarcado, el slider ajusta el BPM de la canción"
        >
          <input
            type="checkbox"
            checked={adjustTarget === 'midi'}
            onChange={(e) => setAdjustTarget(e.target.checked ? 'midi' : 'song')}
            disabled={!canAdjustMidi}
          />
          Ajustar MIDI
        </label>
        <input
          className="midi-transport-slider"
          type="range"
          min={40}
          max={240}
          step={1}
          value={sliderValue}
          onChange={(e) => handleBpmSlider(Number(e.target.value))}
          disabled={adjustTarget === 'midi' && !canAdjustMidi}
          aria-label="Ajustar BPM"
        />
        <span className="midi-transport-readout">
          → {adjustTarget === 'midi' ? 'MIDI' : 'Canción'}
        </span>
      </div>
      {!canAdjustMidi && (
        <p className="midi-transport-hint">
          Sin BPM base del MIDI: solo se puede ajustar el BPM de la canción.
        </p>
      )}

      {/* Fila 3: Sync auto/manual */}
      <div className="midi-transport-row">
        <label
          className="midi-transport-toggle"
          title="Manual: usa las anclas de abajo. Automático: markers de sección o reparto proporcional"
        >
          <input
            type="checkbox"
            checked={syncMode === 'manual'}
            onChange={(e) => onSyncModeChange(e.target.checked ? 'manual' : 'auto')}
          />
          Sync manual (anclas)
        </label>
        {syncMode === 'manual' ? (
          <div className="midi-transport-actions">
            <button
              type="button"
              className="primary"
              onClick={onAddAnchorHere}
              disabled={!isLoaded || totalChords === 0}
              title="Añade un ancla: en el tiempo actual empieza el acorde activo"
            >
              ➕ Anclar aquí
            </button>
            <button
              type="button"
              onClick={onClearAnchors}
              disabled={anchors.length === 0}
              title="Eliminar todas las anclas"
            >
              Limpiar
            </button>
          </div>
        ) : (
          <span className="midi-transport-readout">
            Auto: markers de sección si existen · fallback proporcional
          </span>
        )}
      </div>

      {syncMode === 'manual' && (
        <div className="midi-transport-row">
          {sortedAnchors.length === 0 ? (
            <p className="midi-transport-hint">
              Sin anclas: se usará el reparto automático como fallback. Pausa en
              un punto y pulsa “Anclar aquí”.
            </p>
          ) : (
            <ul className="midi-anchor-list">
              {sortedAnchors.map((a) => {
                const label = chordLabels?.[a.chordIndex] ?? `#${a.chordIndex + 1}`;
                return (
                  <li key={`${a.t}-${a.chordIndex}`} className="midi-anchor-chip">
                    <span>
                      {fmtTime(a.t)} · <strong>{label}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeAnchor(a)}
                      title="Eliminar ancla"
                      aria-label={`Eliminar ancla en ${fmtTime(a.t)}`}
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Fila 4: Offset de latencia */}
      {/* Fila 4: Offset de latencia · badge + slider + reset */}
      <div className="midi-transport-row">
        <button
          type="button"
          className={`midi-offset-badge${offsetMs !== 0 ? ' active' : ''}`}
          onClick={() => onOpenOffsetWizard?.()}
          disabled={!onOpenOffsetWizard}
          title={
            onOpenOffsetWizard
              ? 'Calibrar offset (abre wizard)'
              : 'Offset de latencia'
          }
          aria-label={`Offset actual: ${fmtOffset(offsetMs)}. Abrir wizard de calibración.`}
        >
          <span className="midi-offset-icon" aria-hidden="true">🎯</span>
          <span className="midi-offset-label">Offset</span>
          <span className="midi-offset-value">{fmtOffset(offsetMs)}</span>
        </button>
        <input
          className="midi-transport-slider"
          type="range"
          min={-2000}
          max={2000}
          step={10}
          value={offsetMs}
          onChange={(e) => onOffsetChange(Number(e.target.value))}
          aria-label="Offset de latencia en milisegundos"
          title="Ajuste rápido"
        />
        {offsetMs !== 0 && (
          <button
            type="button"
            className="midi-transport-reset"
            onClick={() => onOffsetChange(0)}
            title="Resetear offset a 0"
          >
            ↺
          </button>
        )}
      </div>
      
      {currentChordLabel && (
        <div className="midi-transport-row">
          <span className="midi-transport-readout">
            Acorde activo: <strong>{currentChordLabel}</strong>
          </span>
        </div>
      )}

      {/* Grid de compases */}
      <MidiBarGrid
        bars={midiPlayer.bars}
        duration={duration}
        currentTime={visualTime}
        baseBpm={baseBpm || undefined}
        tempoMap={midiPlayer.tempoMap}
        timeSignatures={midiPlayer.timeSignatures}
        markers={midiPlayer.markers}
        onSeek={(t) => midiPlayer.seek(t)}
      />
    </section>
  );
}