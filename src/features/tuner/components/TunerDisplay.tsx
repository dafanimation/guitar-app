// ============================================================================
// GuitarAPP · Display del afinador (aguja SVG + nota + cents + cuerdas)
// Ubicación: src/features/tuner/components/TunerDisplay.tsx
// ============================================================================
import type { PitchDetection } from '@/features/tuner/hooks/usePitchDetector';

interface GuitarString {
  label: string;
  midi: number;
  freq: number;
  position: string;
}

const GUITAR_STRINGS: GuitarString[] = [
  { label: 'E2', midi: 40, freq: 82.41,  position: '6ª' },
  { label: 'A2', midi: 45, freq: 110.00, position: '5ª' },
  { label: 'D3', midi: 50, freq: 146.83, position: '4ª' },
  { label: 'G3', midi: 55, freq: 196.00, position: '3ª' },
  { label: 'B3', midi: 59, freq: 246.94, position: '2ª' },
  { label: 'E4', midi: 64, freq: 329.63, position: '1ª' },
];

interface TunerDisplayProps {
  detection: PitchDetection;
}

export function TunerDisplay({ detection }: TunerDisplayProps) {
  const cents = detection.cents;
  const isInTune = cents !== null && Math.abs(cents) <= 5;
  const isClose = cents !== null && Math.abs(cents) <= 15;
  const needleAngle = cents !== null
    ? Math.max(-45, Math.min(45, (cents / 50) * 45))
    : 0;
  const activeString = detection.noteIndex !== null
    ? GUITAR_STRINGS.find((s) => s.midi === detection.noteIndex) ?? null
    : null;

  const needleRad = (needleAngle * Math.PI) / 180;
  const needleLength = 68;
  const needleX = 100 + needleLength * Math.sin(needleRad);
  const needleY = 100 - needleLength * Math.cos(needleRad);
  const needleColor = isInTune ? '#22c55e' : isClose ? '#f59e0b' : '#ef4444';

  const ticks = [-45, -30, -15, -5, 0, 5, 15, 30, 45];

  return (
    <div className={`tuner-display${isInTune ? ' in-tune' : isClose ? ' close' : ''}`}>
      <div className="tuner-arc">
        <svg viewBox="0 0 200 120" role="img" aria-label="Aguja del afinador">
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none" stroke="var(--border-color)" strokeWidth="2"
          />
          {ticks.map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const r1 = 72;
            const r2 = 80;
            const x1 = 100 + r1 * Math.cos(rad);
            const y1 = 100 + r1 * Math.sin(rad);
            const x2 = 100 + r2 * Math.cos(rad);
            const y2 = 100 + r2 * Math.sin(rad);
            const isCenter = deg === 0;
            return (
              <line
                key={deg} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={isCenter ? '#22c55e' : 'var(--muted-text)'}
                strokeWidth={isCenter ? 3 : 1.5}
              />
            );
          })}
          <line
            x1="100" y1="100" x2={needleX} y2={needleY}
            stroke={needleColor} strokeWidth="3" strokeLinecap="round"
            style={{ transition: 'all 0.15s ease' }}
          />
          <circle cx="100" cy="100" r="6" fill="var(--text-color)" />
        </svg>
      </div>

      <div className="tuner-note">
        <strong>{detection.note ?? '—'}</strong>
        <span>{cents !== null ? `${cents > 0 ? '+' : ''}${cents} ¢` : ''}</span>
      </div>

      <div className="tuner-strings">
        {GUITAR_STRINGS.map((s) => (
          <span
            key={s.midi}
            className={activeString?.midi === s.midi ? 'active' : ''}
            title={`${s.position} cuerda · ${s.label}`}
          >
            {s.label}
          </span>
        ))}
      </div>

      {activeString && (
        <p className="tuner-hint">
          {isInTune ? '✔ Afinada' : `Afinando ${activeString.position} cuerda (${activeString.label})`}
        </p>
      )}

      {detection.frequency !== null && (
        <p className="tuner-freq">{detection.frequency.toFixed(1)} Hz</p>
      )}
    </div>
  );
}