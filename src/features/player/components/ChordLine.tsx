// Description: Renders lyric text with chords aligned to exact character positions. The component highlights sung words and allows interaction with chords.  
// Dependencies: React, Line type from '@/types/song'
// Props: line (Line) - The line of lyrics and chords to render; isActive (boolean, optional) - Indicates if the line is currently active; onChordClick (function, optional) - Callback when a chord is clicked; matchedChord (string, optional) - Chord to highlight as matched; sungWords (string[], optional) - List of words that have been sung.
// Location: src/features/player/components/ChordLine.tsx
// Version: 1.0.0
// Mejora: Se ha agregado la propiedad `sungWords` para resaltar las palabras cantadas en la letra, mejorando la experiencia de karaoke y la interacción con los acordes.
// Mejoras : traducir la letra a otros idiomas y permitir la personalización de la apariencia de los acordes y las letras para mejorar la experiencia del usuario.
/** Renders lyric text with chords aligned to exact character positions. */
import type { Line } from '@/types/song';

interface ChordLineProps {
  line: Line;
  isActive?: boolean;
  onChordClick?: (chord: string) => void;
  matchedChord?: string | null;
  sungWords?: string[];
}

export function ChordLine({ line, isActive = false, onChordClick, matchedChord = null, sungWords = [] }: ChordLineProps) {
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
    if (!matchedChord) return false;
    const normalizedChord = normalizeChordName(chord);
    const normalizedMatch = normalizeChordName(matchedChord);
    return normalizedChord === normalizedMatch || normalizedChord[0] === normalizedMatch[0];
  };

  const chordEntries = Array.from(chordsByIndex.entries()).sort(([a], [b]) => a - b);

  if (textCharacters.length === 0) {
    return (
      <div className={`chord-line chord-line-instrumental${isActive ? ' chord-line-active' : ''}`} aria-label="Acordes instrumentales">
        <div className="chord-row" aria-label="Acordes">
          {chordEntries.map(([index, chords]) => (
            <span
              className="chord-row-item"
              style={{ marginLeft: `${index * 0.62}em` }}
              key={index}
            >
              {chords.map((chord, chordIndex) => (
                <button
                  type="button"
                  className={`chord-marker${isMatched(chord) ? ' chord-matched' : ''}`}
                  key={`${chord}-${chordIndex}`}
                  onClick={() => onChordClick?.(chord)}
                >
                  {chord}
                </button>
              ))}
            </span>
          ))}
        </div>
        {line.annotation && <span className="line-annotation">({line.annotation})</span>}
      </div>
    );
  }

  return (
    <div
      className={`chord-line${isActive ? ' chord-line-active' : ''}`}
      aria-label={line.text || undefined}
    >
      <div className="chord-row" aria-label="Acordes">
        {chordEntries.map(([index, chords]) => (
          <span
            className="chord-row-item"
            style={{ marginLeft: index === chordEntries[0]?.[0] ? `${index * 0.62}em` : '0.35em' }}
            key={index}
          >
            {chords.map((chord, chordIndex) => (
              <button
                type="button"
                className={`chord-marker${isMatched(chord) ? ' chord-matched' : ''}`}
                key={`${chord}-${chordIndex}`}
                onClick={() => onChordClick?.(chord)}
              >
                {chord}
              </button>
            ))}
          </span>
        ))}
      </div>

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
