// Description: Renders lyric text with chords aligned to exact character positions.
// Location: src/features/player/components/ChordLine.tsx
// Version: 1.2.0
// Cambios:
//   · v1.2.0 (M5): nuevas props opcionales `activeChordIndex` y `chordProgress`.
//     Pinta una barra fina de duración bajo el acorde activo. Compatible con
//     consumidores existentes (PlayerPage) — todo opcional.
//   · v1.1.0: isMatched solo resalta cuando la línea es la activa.
/** Renders lyric text with chords aligned to exact character positions. */
import type { Line } from '@/types/song';

interface ChordLineProps {
  line: Line;
  isActive?: boolean;
  onChordClick?: (chord: string) => void;
  matchedChord?: string | null;
  sungWords?: string[];
  /** M5: índice del acorde activo DENTRO de `line.chords` (-1 si ninguno). */
  activeChordIndex?: number;
  /** M5: progreso 0..1 del acorde activo. Si es undefined no se pinta barra. */
  chordProgress?: number;
}

export function ChordLine({
  line, isActive = false, onChordClick, matchedChord = null, sungWords = [],
  activeChordIndex = -1, chordProgress,
}: ChordLineProps) {
  const textCharacters = Array.from(line.text);
  const sungRanges = Array.from(line.text.matchAll(/\p{L}+/gu)).flatMap((match) => {
    if (match.index === undefined) return [];
    const start = Array.from(line.text.slice(0, match.index)).length;
    const word = match[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (!sungWords.includes(word)) return [];
    const length = Array.from(match[0]).length;
    return [{ start, end: start + length }];
  });
  const isSungIndex = (index: number) => sungRanges.some((range) => index >= range.start && index < range.end);

  const chordsByIndex = new Map<number, string[]>();
  for (const chord of line.chords) {
    const existing = chordsByIndex.get(chord.index) ?? [];
    existing.push(chord.chord);
    chordsByIndex.set(chord.index, existing);
  }

  const normalizeChordName = (chord: string) =>
    chord.replace(/\s+/g, '').replace(/\([^)]*\)/g, '').replace(/\/.+$/, '').toLowerCase();

  const isMatched = (chord: string) => {
    if (!isActive) return false;
    if (!matchedChord) return false;
    const normalizedChord = normalizeChordName(chord);
    const normalizedMatch = normalizeChordName(matchedChord);
    return normalizedChord === normalizedMatch || normalizedChord[0] === normalizedMatch[0];
  };

  const chordEntries = Array.from(chordsByIndex.entries()).sort(([a], [b]) => a - b);

  // Contador global sobre el array "aplanado" de acordes de la línea.
  // Debe coincidir con `line.chords` (asumimos que viene ordenado por `index`
  // de carácter, que es lo estándar). Si el parser mete acordes en otro orden,
  // hay que ordenar `line.chords` por `index` antes de pasarlo aquí.
  let chordCounter = 0;

  const chordRow = (
    <div className="chord-row" aria-label="Acordes">
      {chordEntries.map(([index, chords]) => {
        const entryStart = chordCounter;
        chordCounter += chords.length;
        const entryEnd = chordCounter;
        const isEntryActive =
          activeChordIndex >= entryStart && activeChordIndex < entryEnd;

        return (
          <span
            className="chord-row-item"
            style={{ marginLeft: index === chordEntries[0]?.[0] ? `${index * 0.62}em` : '0.35em' }}
            key={index}
          >
            {chords.map((chord, chordIndex) => (
              <button
                type="button"
                className={`chord-marker${isMatched(chord) ? ' chord-matched' : ''}${isEntryActive ? ' chord-active' : ''}`}
                key={`${chord}-${chordIndex}`}
                onClick={() => onChordClick?.(chord)}
              >
                {chord}
                {isEntryActive && chordProgress !== undefined && (
                  <span className="chord-progress-bar" aria-hidden="true">
                    <span
                      className="chord-progress-fill"
                      style={{ width: `${Math.max(0, Math.min(1, chordProgress)) * 100}%` }}
                    />
                  </span>
                )}
              </button>
            ))}
          </span>
        );
      })}
    </div>
  );

  if (textCharacters.length === 0) {
    return (
      <div
        className={`chord-line chord-line-instrumental${isActive ? ' chord-line-active' : ''}`}
        aria-label="Acordes instrumentales"
      >
        {chordRow}
        {line.annotation && <span className="line-annotation">({line.annotation})</span>}
      </div>
    );
  }

  return (
    <div
      className={`chord-line${isActive ? ' chord-line-active' : ''}`}
      aria-label={line.text || undefined}
    >
      {chordRow}

      <div className="lyric-row">
        {textCharacters.map((character, index) => (
          <span
            className={`chord-character${character === ' ' ? ' chord-space' : ''}${isSungIndex(index) ? ' karaoke-character' : ''}`}
            key={`${index}-${character}`}
          >
            {character}
          </span>
        ))}
        {line.annotation && <span className="line-annotation">({line.annotation})</span>}
      </div>
    </div>
  );
}