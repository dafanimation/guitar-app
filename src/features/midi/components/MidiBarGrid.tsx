// ============================================================================
// Grid de compases del MIDI (solo grid, sin pentagrama)
//   · Barras proporcionales a la duración de cada compás
//   · Playhead sincronizado con midiPlayer.currentTime
//   · Click → seek
//   · Fallback: si el player no expone `bars`, estima compases con BPM/4·4
// ============================================================================
import { useMemo, type MouseEvent } from 'react';
import type { MidiBarInfo, MidiMarkerInfo } from '@/features/midi/audio/midiPlayerApi';

interface MidiBarGridProps {
  bars?: MidiBarInfo[];
  duration: number;
  currentTime: number;
  baseBpm?: number;
  tempoMap?: Array<{ time?: number; timeSec?: number; t?: number; bpm: number }>;
  timeSignatures?: Array<{
    time?: number; timeSec?: number; t?: number;
    numerator: number; denominator: number;
  }>;
  markers?: MidiMarkerInfo[];
  onSeek?: (timeSec: number) => void;
  className?: string;
}

function numOrUndef(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function buildFallbackBars(
  duration: number,
  baseBpm?: number,
  tempoMap?: MidiBarGridProps['tempoMap'],
  timeSignatures?: MidiBarGridProps['timeSignatures'],
): MidiBarInfo[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const defaultBpm = baseBpm && baseBpm > 0 ? baseBpm : 120;

  type Ev = { t: number; bpm?: number; num?: number; den?: number };
  const events: Ev[] = [];

  const pushEvent = (rawT: unknown, patch: Partial<Ev>) => {
    const t = numOrUndef(rawT);
    if (t === undefined) return;
    // Ignoramos eventos con tiempos que parezcan ticks (fuera de rango)
    if (t < 0 || t > duration + 0.5) return;
    events.push({ t: Math.max(0, Math.min(duration, t)), ...patch });
  };

  if (tempoMap) {
    for (const e of tempoMap) pushEvent(e.time ?? e.timeSec ?? e.t, { bpm: e.bpm });
  }
  if (timeSignatures) {
    for (const e of timeSignatures) {
      pushEvent(e.time ?? e.timeSec ?? e.t, { num: e.numerator, den: e.denominator });
    }
  }

  events.sort((a, b) => a.t - b.t);

  // Dedupe/merge mismo t
  const merged: Ev[] = [];
  for (const e of events) {
    if (merged.length && Math.abs(merged[merged.length - 1].t - e.t) < 1e-4) {
      Object.assign(merged[merged.length - 1], e);
    } else {
      merged.push({ ...e });
    }
  }

  let curBpm = defaultBpm;
  let curNum = 4;
  let curDen = 4;
  let idx = 0;
  while (idx < merged.length && merged[idx].t <= 1e-6) {
    curBpm = merged[idx].bpm ?? curBpm;
    curNum = merged[idx].num ?? curNum;
    curDen = merged[idx].den ?? curDen;
    idx++;
  }

  const segments: Array<{ start: number; end: number; bpm: number; num: number; den: number }> = [];
  let cursor = 0;

  while (cursor < duration - 1e-6) {
    const nextEventT = idx < merged.length ? Math.min(merged[idx].t, duration) : duration;
    const segEnd = nextEventT > cursor + 1e-6 ? nextEventT : duration;
    if (segEnd > cursor + 1e-6) {
      segments.push({ start: cursor, end: segEnd, bpm: curBpm, num: curNum, den: curDen });
    }
    cursor = segEnd;
    while (idx < merged.length && merged[idx].t <= cursor + 1e-6) {
      curBpm = merged[idx].bpm ?? curBpm;
      curNum = merged[idx].num ?? curNum;
      curDen = merged[idx].den ?? curDen;
      idx++;
    }
    if (idx >= merged.length && cursor >= duration - 1e-6) break;
  }

  const bars: MidiBarInfo[] = [];
  let barIndex = 1;

  for (const seg of segments) {
    const beatLen = 60 / Math.max(1, seg.bpm);
    const barLen = Math.max(
      0.05,
      seg.num * (4 / Math.max(1, seg.den)) * beatLen,
    );
    let t0 = seg.start;
    while (t0 < seg.end - 1e-4 && bars.length < 2000) {
      const t1 = Math.min(seg.end, t0 + barLen);
      bars.push({
        index: barIndex++,
        start: t0,
        end: t1,
        bpm: seg.bpm,
        numerator: seg.num,
        denominator: seg.den,
      });
      t0 = t1;
    }
  }

  return bars;
}

function markerSeconds(m: MidiMarkerInfo): number {
  return Number(m.time ?? m.timeSec ?? m.t ?? NaN);
}

export function MidiBarGrid({
  bars,
  duration,
  currentTime,
  baseBpm,
  tempoMap,
  timeSignatures,
  markers,
  onSeek,
  className,
}: MidiBarGridProps) {
  const effectiveBars = useMemo(() => {
    if (bars && bars.length > 0) return bars;
    return buildFallbackBars(duration, baseBpm, tempoMap, timeSignatures);
  }, [bars, duration, baseBpm, tempoMap, timeSignatures]);

  const safeDuration = duration > 0 ? duration : 1;
  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  const showAllLabels = effectiveBars.length <= 32;
  const labelStep = Math.max(1, Math.ceil(effectiveBars.length / 24));

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onSeek || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <div
      className={`midi-grid${onSeek ? '' : ' no-seek'}${className ? ` ${className}` : ''}`}
      onClick={handleClick}
      role={onSeek ? 'slider' : undefined}
      aria-label="Línea de compases MIDI"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      title={onSeek ? 'Click para saltar a un punto del MIDI' : undefined}
    >
      {effectiveBars.map((bar, i) => {
        const left = (bar.start / safeDuration) * 100;
        const width = Math.max(0.2, ((bar.end - bar.start) / safeDuration) * 100);
        const isLast = i === effectiveBars.length - 1;
        const active =
          currentTime >= bar.start - 1e-6 &&
          (currentTime < bar.end - 1e-6 || (isLast && currentTime <= bar.end + 1e-6));

        const showLabel = showAllLabels || bar.index === 1 || (bar.index - 1) % labelStep === 0;

        return (
          <div
            key={bar.index}
            className={`midi-grid-bar${active ? ' active' : ''}`}
            style={{ left: `${left}%`, width: `${width}%` }}
            title={`Compás ${bar.index}${bar.bpm ? ` · ${Math.round(bar.bpm)} BPM` : ''}`}
          >
            {showLabel && <span>{bar.index}</span>}
          </div>
        );
      })}

      {markers?.map((m, i) => {
        const t = markerSeconds(m);
        if (!Number.isFinite(t) || t < 0 || t > safeDuration) return null;
        return (
          <span
            key={`mk-${i}`}
            className="midi-grid-marker"
            style={{ left: `${(t / safeDuration) * 100}%` }}
            data-label={m.text ?? ''}
            title={m.text ?? ''}
          />
        );
      })}

      <div className="midi-grid-playhead" style={{ left: `${playheadPct}%` }} />
    </div>
  );
}