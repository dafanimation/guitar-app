// ============================================================================
// GuitarAPP · Reproductor MIDI con Tone.js
// Ubicación: src/features/midi/audio/useMidiPlayer.ts
// v1.2.0
//
// Novedades v1.2.0:
//   · tempoScale reimplementado sin `playbackRate` (no existe en Tone.js).
//     Ahora se aplica RE-AGENDANDO:
//       - Al agendar: note.time / scale, note.duration / scale.
//       - Transport.seconds trabaja en "segundos escalados" (wall-clock).
//       - currentTime = Transport.seconds * scale  → timeline original.
//       - seek(t) → Transport.seconds = t / scale.
//       - Cambio de scale en vivo: stop → reschedule → set seconds → start.
//     · duration, bars, tempoMap, timeSignatures, getBarBeat siguen en
//       timeline ORIGINAL (los consumidores no cambian).
//
// Novedades v1.1.0:
//   · Master volume (GainNode) + setVolume.
//   · tempoScale (baseBpm / effectiveBpm).
//   · bars / markers / tempoMap / timeSignatures / getBarBeat.
//   · seek() suelta notas (releaseAll) para evitar hanging notes.
// ============================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import { Midi } from '@tonejs/midi';
import { db } from '@/lib/db';
import type { MidiTrack } from '@/types/song';

// ── Tipos públicos ──────────────────────────────────────────────────────
export interface MidiBarInfo {
  index: number;       // 1-based
  start: number;       // segundos (timeline original)
  end: number;
  bpm?: number;
  numerator?: number;
  denominator?: number;
}

export interface MidiMarkerInfo {
  time: number;
  text: string;
}

export interface MidiTempoEvent {
  time: number; // segundos (timeline original)
  bpm: number;
}

export interface MidiTimeSignatureEvent {
  time: number; // segundos (timeline original)
  numerator: number;
  denominator: number;
}

export interface BarBeatInfo {
  bar: number;
  beat: number;
  numerator: number;
  denominator: number;
  bpm: number;
}

export interface MidiPlayerApi {
  // ── v1.0.0 ──────────────────────────────────────────────────────────
  isLoaded: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  error: string | null;

  play: () => Promise<void>;
  pause: () => void;
  stop: () => void;
  seek: (timeSec: number) => void;
  refresh: () => Promise<void>;

  // ── v1.1.0 ──────────────────────────────────────────────────────────
  volume: number;
  setVolume: (v: number) => void;

  tempoScale: number;
  setTempoScale: (scale: number) => void;

  baseBpm: number;
  effectiveBpm: number;

  bars: MidiBarInfo[];
  markers: MidiMarkerInfo[];
  tempoMap: MidiTempoEvent[];
  timeSignatures: MidiTimeSignatureEvent[];

  getBarBeat: (t?: number) => BarBeatInfo | null;
}

// ── Helpers ─────────────────────────────────────────────────────────────
function isPercussionName(name: string, instrument: string, channel: number): boolean {
  if (channel === 9) return true;
  const low = `${name} ${instrument}`.toLowerCase();
  return /drum|percussion|kit|hat|snare|kick/.test(low);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function numOrFirst(...candidates: unknown[]): number | undefined {
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c)) return c;
    if (typeof c === 'string') {
      const n = Number(c);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function ticksToSeconds(midi: Midi, ticks: number, bpmHint: number): number {
  const header = midi.header as unknown as {
    ppq?: number;
    ticksToSeconds?: (t: number) => number;
  };
  if (typeof header.ticksToSeconds === 'function') {
    try {
      const v = header.ticksToSeconds(ticks);
      if (Number.isFinite(v)) return v;
    } catch { /* ignore */ }
  }
  const ppq = header.ppq && header.ppq > 0 ? header.ppq : 480;
  const bpm = bpmHint > 0 ? bpmHint : 120;
  return (ticks / ppq) * (60 / bpm);
}

function extractTempoMap(midi: Midi): MidiTempoEvent[] {
  const rawTempos = (midi.header.tempos ?? []) as Array<{
    ticks?: number;
    time?: number;
    bpm: number;
  }>;
  const out: MidiTempoEvent[] = [];
  let lastBpm = 120;
  for (const e of rawTempos) {
    const bpm = Number.isFinite(e.bpm) && e.bpm > 0 ? e.bpm : lastBpm;
    lastBpm = bpm;
    let t = numOrFirst(e.time);
    if (t === undefined && typeof e.ticks === 'number') {
      t = ticksToSeconds(midi, e.ticks, bpm);
    }
    if (t !== undefined) out.push({ time: t, bpm });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

function extractTimeSignatures(midi: Midi): MidiTimeSignatureEvent[] {
  const raw = (midi.header.timeSignatures ?? []) as Array<{
    ticks?: number;
    time?: number;
    timeSignature: [number, number] | number[];
  }>;
  const out: MidiTimeSignatureEvent[] = [];
  for (const e of raw) {
    let t = numOrFirst(e.time);
    if (t === undefined && typeof e.ticks === 'number') {
      t = ticksToSeconds(midi, e.ticks, 120);
    }
    if (t === undefined) continue;
    const arr = e.timeSignature;
    let num = 4;
    let den = 4;
    if (Array.isArray(arr) && arr.length >= 2) {
      num = Number.isFinite(arr[0]) && arr[0] > 0 ? arr[0] : 4;
      const rawDen = arr[1];
      den = Number.isFinite(rawDen) && rawDen > 0
        ? (rawDen <= 8 && rawDen < 4 ? 2 ** rawDen : rawDen)
        : 4;
    }
    out.push({ time: t, numerator: num, denominator: den });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

function extractMarkers(midi: Midi): MidiMarkerInfo[] {
  const out: MidiMarkerInfo[] = [];
  try {
    const anyMidi = midi as unknown as {
      header?: {
        markers?: Array<{
          time?: number; timeSec?: number; t?: number;
          ticks?: number; text?: string;
        }>;
      };
    };
    const arr = anyMidi.header?.markers;
    if (Array.isArray(arr)) {
      for (const m of arr) {
        let t = numOrFirst(m.time, m.timeSec, m.t);
        if (t === undefined && typeof m.ticks === 'number') {
          t = ticksToSeconds(midi, m.ticks, 120);
        }
        const text = (m.text ?? '').trim();
        if (t !== undefined && text) out.push({ time: t, text });
      }
    }
  } catch { /* ignore */ }
  out.sort((a, b) => a.time - b.time);
  return out;
}

function computeBars(
  tempoMap: MidiTempoEvent[],
  timeSigs: MidiTimeSignatureEvent[],
  duration: number,
): MidiBarInfo[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const tempos = tempoMap.length > 0 ? [...tempoMap] : [{ time: 0, bpm: 120 }];
  if (tempos[0].time > 1e-3) tempos.unshift({ time: 0, bpm: tempos[0].bpm });
  tempos.sort((a, b) => a.time - b.time);

  const tss =
    timeSigs.length > 0
      ? [...timeSigs]
      : [{ time: 0, numerator: 4, denominator: 4 }];
  if (tss[0].time > 1e-3) {
    tss.unshift({ time: 0, numerator: tss[0].numerator, denominator: tss[0].denominator });
  }
  tss.sort((a, b) => a.time - b.time);

  type Change = { time: number; bpm?: number; num?: number; den?: number };
  const raw: Change[] = [];
  for (const t of tempos) raw.push({ time: t.time, bpm: t.bpm });
  for (const ts of tss) raw.push({ time: ts.time, num: ts.numerator, den: ts.denominator });
  raw.sort((a, b) => a.time - b.time);

  const merged: Change[] = [];
  for (const c of raw) {
    if (merged.length && Math.abs(merged[merged.length - 1].time - c.time) < 1e-4) {
      Object.assign(merged[merged.length - 1], c);
    } else {
      merged.push({ ...c });
    }
  }

  let curBpm = 120;
  let curNum = 4;
  let curDen = 4;
  let idx = 0;
  while (idx < merged.length && merged[idx].time <= 1e-6) {
    curBpm = merged[idx].bpm ?? curBpm;
    curNum = merged[idx].num ?? curNum;
    curDen = merged[idx].den ?? curDen;
    idx++;
  }

  const bars: MidiBarInfo[] = [];
  let barIndex = 1;
  let cursor = 0;

  while (cursor < duration - 1e-6) {
    const nextChangeTime =
      idx < merged.length ? Math.min(merged[idx].time, duration) : duration;
    const segEnd = nextChangeTime > cursor + 1e-6 ? nextChangeTime : duration;

    const beatLen = 60 / Math.max(1, curBpm);
    const barLen = Math.max(0.05, curNum * (4 / Math.max(1, curDen)) * beatLen);

    let t0 = cursor;
    while (t0 < segEnd - 1e-4 && bars.length < 4000) {
      const t1 = Math.min(segEnd, t0 + barLen);
      bars.push({
        index: barIndex++,
        start: t0,
        end: t1,
        bpm: curBpm,
        numerator: curNum,
        denominator: curDen,
      });
      t0 = t1;
    }
    cursor = segEnd;

    while (idx < merged.length && merged[idx].time <= cursor + 1e-6) {
      curBpm = merged[idx].bpm ?? curBpm;
      curNum = merged[idx].num ?? curNum;
      curDen = merged[idx].den ?? curDen;
      idx++;
    }
    if (idx >= merged.length && cursor >= duration - 1e-6) break;
  }

  return bars;
}

// ── Hook ────────────────────────────────────────────────────────────────
export function useMidiPlayer(trackId: string | null): MidiPlayerApi {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // v1.1.0
  const [volume, setVolumeState] = useState<number>(0.8);
  const [tempoScale, setTempoScaleState] = useState<number>(1);
  const [bars, setBars] = useState<MidiBarInfo[]>([]);
  const [markers, setMarkers] = useState<MidiMarkerInfo[]>([]);
  const [tempoMap, setTempoMap] = useState<MidiTempoEvent[]>([]);
  const [timeSignatures, setTimeSignatures] = useState<MidiTimeSignatureEvent[]>([]);
  const [baseBpm, setBaseBpm] = useState<number>(120);

  const midiRef = useRef<Midi | null>(null);
  const metaRef = useRef<MidiTrack | null>(null);
  const synthRef = useRef<Tone.PolySynth | null>(null);
  const masterGainRef = useRef<Tone.Gain | null>(null);
  const scheduledRef = useRef(false);
  const rafRef = useRef(0);

  // Refs espejo
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const tempoScaleRef = useRef(1);
  const volumeRef = useRef(0.8);
  const isPlayingRef = useRef(false);
  const prevTrackIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);
  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { tempoScaleRef.current = tempoScale; }, [tempoScale]);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  // ── Helpers internos ──────────────────────────────────────────────────
  const ensureMasterGain = useCallback((): Tone.Gain => {
    if (!masterGainRef.current) {
      masterGainRef.current = new Tone.Gain(volumeRef.current || 0.8).toDestination();
    }
    return masterGainRef.current;
  }, []);

  const ensureSynth = useCallback((): Tone.PolySynth => {
    if (!synthRef.current) {
      const gain = ensureMasterGain();
      synthRef.current = new Tone.PolySynth(Tone.Synth, {
        maxPolyphony: 48,
      } as unknown as Partial<Tone.PolySynthOptions<Tone.Synth>>).connect(gain);
    }
    return synthRef.current;
  }, [ensureMasterGain]);

  const stopInternal = useCallback(() => {
    try {
      Tone.Transport.stop();
      Tone.Transport.seconds = 0;
    } catch { /* Tone no iniciado */ }
    synthRef.current?.releaseAll();
    setIsPlaying(false);
    setCurrentTime(0);
    currentTimeRef.current = 0;
  }, []);

  // ── Scheduling parametrizado por escala ──────────────────────────────
  // Todas las notas se agendan en `note.time / scale` (wall-clock sobre
  // Transport.seconds). `Transport.seconds` se mantiene en dominio escalado.
  // `currentTime` público = `Transport.seconds * scale` (timeline original).
  const scheduleAt = useCallback((scale: number) => {
    const midi = midiRef.current;
    if (!midi) return;
    const meta = metaRef.current;
    const synth = ensureSynth();
    const s = clamp(scale, 0.25, 4);

    try { Tone.Transport.cancel(0); } catch { /* ignore */ }

    midi.tracks.forEach((track, index) => {
      const id = `track-${index}`;
      const info = meta?.tracks.find((t) => t.id === id);
      const isPerc = isPercussionName(
        track.name ?? '',
        track.instrument?.name ?? '',
        track.channel,
      );
      const defaultEnabled = info ? info.defaultEnabled : !isPerc;
      if (!defaultEnabled) return;

      track.notes.forEach((note) => {
        const time = note.time / s;
        const dur = Math.max(0.05, note.duration / s);
        const freq = Tone.Frequency(note.midi, 'midi').toFrequency();
        const velocity = Math.max(0.15, Math.min(1, note.velocity || 0.8));
        Tone.Transport.schedule((t) => {
          synth.triggerAttackRelease(freq, dur, t, velocity);
        }, time);
      });
    });

    scheduledRef.current = true;
  }, [ensureSynth]);

  const scheduleAll = useCallback(() => {
    if (scheduledRef.current) return;
    scheduleAt(tempoScaleRef.current);
  }, [scheduleAt]);

  // ── Carga ─────────────────────────────────────────────────────────────
  const refresh = useCallback(async () => {
    const trackChanged = prevTrackIdRef.current !== trackId;
    prevTrackIdRef.current = trackId;

    stopInternal();
    scheduledRef.current = false;
    try { Tone.Transport.cancel(0); } catch { /* ignore */ }

    // Reset tempoScale al cambiar de canción (no al togglear pistas)
    if (trackChanged) {
      setTempoScaleState(1);
      tempoScaleRef.current = 1;
    }

    if (!trackId) {
      midiRef.current = null;
      metaRef.current = null;
      setIsLoaded(false);
      setDuration(0);
      setError(null);
      setBars([]);
      setMarkers([]);
      setTempoMap([]);
      setTimeSignatures([]);
      setBaseBpm(120);
      return;
    }

    try {
      const [meta, blobRow] = await Promise.all([
        db.midiTracks.get(trackId),
        db.midiBlobs.get(trackId),
      ]);
      if (!meta || !blobRow) {
        setIsLoaded(false);
        setDuration(meta?.durationSec ?? 0);
        setError('MIDI no disponible localmente. Sincroniza o vuelve a subirlo.');
        setBars([]);
        setMarkers([]);
        setTempoMap([]);
        setTimeSignatures([]);
        setBaseBpm(120);
        return;
      }

      const arrayBuffer = await blobRow.blob.arrayBuffer();
      const midi = new Midi(arrayBuffer);
      midiRef.current = midi;
      metaRef.current = meta;

      const dur = midi.duration || meta.durationSec || 0;
      const tempoMapDerived = extractTempoMap(midi);
      const timeSigsDerived = extractTimeSignatures(midi);
      const markersDerived = extractMarkers(midi);
      const barsDerived = computeBars(tempoMapDerived, timeSigsDerived, dur);
      const firstBpm = tempoMapDerived[0]?.bpm ?? 120;

      setDuration(dur);
      setCurrentTime(0);
      currentTimeRef.current = 0;
      setTempoMap(tempoMapDerived);
      setTimeSignatures(timeSigsDerived);
      setMarkers(markersDerived);
      setBars(barsDerived);
      setBaseBpm(firstBpm);
      setIsLoaded(true);
      setError(null);
    } catch (err) {
      console.error('[useMidiPlayer] Error cargando MIDI', err);
      midiRef.current = null;
      metaRef.current = null;
      setIsLoaded(false);
      setError('No se pudo interpretar el archivo MIDI.');
    }
  }, [trackId, stopInternal]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    stopInternal();
    scheduledRef.current = false;
    try { Tone.Transport.cancel(0); } catch { /* ignore */ }
    synthRef.current?.dispose();
    synthRef.current = null;
    masterGainRef.current?.dispose();
    masterGainRef.current = null;
  }, [stopInternal]);

  // ── Transport ─────────────────────────────────────────────────────────
  const play = useCallback(async () => {
    if (!midiRef.current) return;
    try {
      await Tone.start();
      scheduleAll();
      Tone.Transport.start();
      setIsPlaying(true);
      setError(null);
    } catch (err) {
      console.error('[useMidiPlayer] Error play', err);
      setError('No se pudo iniciar la reproducción MIDI.');
    }
  }, [scheduleAll]);

  const pause = useCallback(() => {
    try { Tone.Transport.pause(); } catch { /* ignore */ }
    synthRef.current?.releaseAll();
    setIsPlaying(false);
  }, []);

  const stop = useCallback(() => {
    stopInternal();
  }, [stopInternal]);

  const seek = useCallback((timeSec: number) => {
    const max = durationRef.current;
    const clamped = Math.max(0, Math.min(max, timeSec));
    const scale = tempoScaleRef.current || 1;
    // Transport.seconds trabaja en dominio escalado
    try { Tone.Transport.seconds = clamped / scale; } catch { /* ignore */ }
    synthRef.current?.releaseAll();
    setCurrentTime(clamped);
    currentTimeRef.current = clamped;
  }, []);

  // ── Volumen ───────────────────────────────────────────────────────────
  const setVolume = useCallback((v: number) => {
    const safe = clamp(v, 0, 1);
    setVolumeState(safe);
    volumeRef.current = safe;
    try {
      const g = ensureMasterGain();
      g.gain.value = safe;
    } catch { /* Tone no iniciado */ }
  }, [ensureMasterGain]);

  // ── tempoScale (reschedule real) ─────────────────────────────────────
  const setTempoScale = useCallback((scale: number) => {
    const safe = clamp(scale, 0.25, 4);
    const prev = tempoScaleRef.current;
    setTempoScaleState(safe);
    tempoScaleRef.current = safe;

    if (!midiRef.current) return;
    if (Math.abs(prev - safe) < 1e-4) return;
    if (!scheduledRef.current) return; // aún no agendado → play() usará el nuevo valor

    const wasPlaying = isPlayingRef.current;
    const origPos = Math.max(
      0,
      Math.min(durationRef.current, currentTimeRef.current),
    );

    try { Tone.Transport.stop(); } catch { /* ignore */ }
    synthRef.current?.releaseAll();

    scheduledRef.current = false;
    scheduleAt(safe);

    try { Tone.Transport.seconds = origPos / safe; } catch { /* ignore */ }

    if (wasPlaying) {
      try { Tone.Transport.start(); } catch { /* ignore */ }
    }
    setCurrentTime(origPos);
    currentTimeRef.current = origPos;
  }, [scheduleAt]);

  // ── getBarBeat ────────────────────────────────────────────────────────
  const getBarBeat = useCallback((t?: number): BarBeatInfo | null => {
    if (bars.length === 0) return null;
    const time = typeof t === 'number' ? t : currentTimeRef.current;

    let lo = 0;
    let hi = bars.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (bars[mid].start <= time) lo = mid;
      else hi = mid - 1;
    }
    const bar = bars[lo];
    if (!bar) return null;

    const num = bar.numerator ?? 4;
    const den = bar.denominator ?? 4;
    const bpm = bar.bpm ?? 120;

    const posInBar = Math.max(0, Math.min(bar.end - bar.start, time - bar.start));
    const beatLen = (60 / Math.max(1, bpm)) * (4 / Math.max(1, den));
    const beat = Math.min(num, Math.floor(posInBar / Math.max(0.001, beatLen)) + 1);

    return { bar: bar.index, beat, numerator: num, denominator: den, bpm };
  }, [bars]);

  // ── rAF tick ──────────────────────────────────────────────────────────
  // Transport.seconds está en dominio escalado → currentTime = seconds * scale
  // (timeline original).
  useEffect(() => {
    if (!isPlaying) return;
    const tick = () => {
      let scaledSec = 0;
      try { scaledSec = Tone.Transport.seconds; } catch { scaledSec = 0; }
      const scale = tempoScaleRef.current || 1;
      const origSec = scaledSec * scale;
      setCurrentTime(origSec);
      currentTimeRef.current = origSec;
      const end = midiRef.current?.duration ?? durationRef.current;
      if (end > 0 && origSec >= end - 0.03) {
        stopInternal();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isPlaying, stopInternal]);

  const effectiveBpm = useMemo(() => baseBpm * tempoScale, [baseBpm, tempoScale]);

  return {
    // v1.0.0
    isLoaded,
    isPlaying,
    currentTime,
    duration,
    error,
    play,
    pause,
    stop,
    seek,
    refresh,

    // v1.1.0
    volume,
    setVolume,
    tempoScale,
    setTempoScale,
    baseBpm,
    effectiveBpm,
    bars,
    markers,
    tempoMap,
    timeSignatures,
    getBarBeat,
  };
}