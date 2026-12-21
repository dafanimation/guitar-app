// ============================================================================
// Sincronización letra/acordes ↔ timeline MIDI
//   · Anclas manuales: { t (seg MIDI), chordIndex }
//   · Auto: markers de sección si existen → si no, proporcional
// ============================================================================
export interface SyncAnchor {
  /** Segundos en timeline original del MIDI. */
  t: number;
  /** Índice global de acorde (0-based) que empieza en `t`. */
  chordIndex: number;
}

export interface SyncResult {
  index: number;
  progress: number;
  ratio: number;
  source: 'anchors' | 'markers' | 'proportional';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Calcula el acorde activo y su progreso (0..1) a partir de anclas.
 * Modelo: cada ancla indica "en t empieza chordIndex". Entre dos anclas
 * A(i) → B(j) se reparten uniformemente los acordes i, i+1, ..., j-1.
 * Si j <= i, se mantiene el acorde i durante todo el tramo.
 */
export function computeSyncFromAnchors(
  t: number,
  duration: number,
  totalChords: number,
  anchors: SyncAnchor[],
): SyncResult | null {
  if (totalChords <= 0 || !Number.isFinite(duration) || duration <= 0) return null;
  if (!anchors || anchors.length === 0) return null;

  const sorted = anchors
    .filter((a) => Number.isFinite(a.t) && Number.isFinite(a.chordIndex))
    .map((a) => ({
      t: clamp(a.t, 0, duration),
      chordIndex: clamp(Math.round(a.chordIndex), 0, totalChords - 1),
    }))
    .sort((a, b) => a.t - b.t);

  if (sorted.length === 0) return null;

  // Dedupe mismo t (se queda el último)
  const dedup: SyncAnchor[] = [];
  for (const a of sorted) {
    if (dedup.length && Math.abs(dedup[dedup.length - 1].t - a.t) < 1e-3) {
      dedup[dedup.length - 1] = a;
    } else {
      dedup.push(a);
    }
  }

  // Límites virtuales: inicio (chord 0) y fin (totalChords)
  const list: SyncAnchor[] = [];
  if (dedup[0].t > 1e-3) list.push({ t: 0, chordIndex: 0 });
  list.push(...dedup);
  if (dedup[dedup.length - 1].t < duration - 1e-3) {
    list.push({ t: duration, chordIndex: totalChords });
  }

  const clampedT = clamp(t, 0, duration);
  const ratio = clampedT / duration;

  if (clampedT <= list[0].t) {
    return {
      index: clamp(list[0].chordIndex, 0, totalChords - 1),
      progress: 0,
      ratio,
      source: 'anchors',
    };
  }
  if (clampedT >= list[list.length - 1].t) {
    return {
      index: clamp(list[list.length - 1].chordIndex, 0, totalChords - 1),
      progress: 0,
      ratio,
      source: 'anchors',
    };
  }

  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (clampedT >= a.t && clampedT <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      const ratioIn = (clampedT - a.t) / span;
      const count = b.chordIndex - a.chordIndex;

      if (count > 0) {
        const pos = ratioIn * count;
        const step = Math.min(count - 1, Math.max(0, Math.floor(pos)));
        const index = clamp(a.chordIndex + step, 0, totalChords - 1);
        return {
          index,
          progress: clamp(pos - step, 0, 1),
          ratio,
          source: 'anchors',
        };
      }

      return {
        index: clamp(a.chordIndex, 0, totalChords - 1),
        progress: clamp(ratioIn, 0, 1),
        ratio,
        source: 'anchors',
      };
    }
  }

  return {
    index: clamp(totalChords - 1, 0, totalChords - 1),
    progress: 0,
    ratio,
    source: 'anchors',
  };
}

function markerTime(m: { time?: number; timeSec?: number; t?: number }): number {
  return Number(m.time ?? m.timeSec ?? m.t ?? NaN);
}

/**
 * Auto: intenta construir anclas a partir de markers que coincidan con
 * labels de sección. Si hay <2 coincidencias, cae a reparto proporcional.
 */
export function computeAutoSync(
  t: number,
  duration: number,
  totalChords: number,
  markers: Array<{ time?: number; timeSec?: number; t?: number; text?: string }> | undefined,
  sectionStartChord: Array<{ sectionIndex: number; label: string; chordIndex: number }>,
): SyncResult | null {
  if (!Number.isFinite(duration) || duration <= 0 || totalChords <= 0) return null;

  if (markers && markers.length > 0 && sectionStartChord.length > 0) {
    const anchors: SyncAnchor[] = [];
    for (const s of sectionStartChord) {
      const label = (s.label ?? '').trim().toLowerCase();
      if (!label) continue;
      const found = markers.find(
        (mk) => (mk.text ?? '').trim().toLowerCase() === label,
      );
      if (found) {
        const mt = markerTime(found);
        if (Number.isFinite(mt)) {
          anchors.push({ t: mt, chordIndex: s.chordIndex });
        }
      }
    }
    if (anchors.length >= 2) {
      const res = computeSyncFromAnchors(t, duration, totalChords, anchors);
      if (res) return { ...res, source: 'markers' };
    }
  }

  const clampedT = clamp(t, 0, duration);
  const ratio = clampedT / duration;
  const scaled = ratio * totalChords;
  const index = clamp(Math.floor(scaled), 0, totalChords - 1);
  return {
    index,
    progress: clamp(scaled - index, 0, 1),
    ratio,
    source: 'proportional',
  };
}