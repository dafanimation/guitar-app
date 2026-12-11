/** Renders lyric text with chords aligned to exact character positions. */
import type { CSSProperties } from 'react';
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

  if (textCharacters.length === 0) {
    const positions = Array.from(chordsByIndex.entries()).sort(([a], [b]) => a - b);

    return (
      <div className={`chord-line chord-line-instrumental${isActive ? ' chord-line-active' : ''}`} aria-label="Acordes instrumentales">
        {positions.map(([index, chords]) => (
          <span
            className="instrumental-chord-slot"
            style={{ marginLeft: index === positions[0]?.[0] ? `${index * 0.62}em` : '0.35em' }}
            key={index}
          >
            {chords.map((chord, chordIndex) => (
              <span
                className={`chord-marker instrumental-chord${isMatched(chord) ? ' chord-matched' : ''}`}
                key={`${chord}-${chordIndex}`}
                role="button"
                tabIndex={0}
                onClick={() => onChordClick?.(chord)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') onChordClick?.(chord);
                }}
              >
                {chord}
              </span>
            ))}
          </span>
        ))}
        {line.annotation && <span className="line-annotation">({line.annotation})</span>}
      </div>
    );
  }

  return (
    <div
      className={`chord-line${isActive ? ' chord-line-active' : ''}`}
      aria-label={line.text || undefined}
    >
      {textCharacters.map((character, index) => {
        const chords = chordsByIndex.get(index) ?? [];
        const longestChord = chords.reduce((longest, chord) =>
          chord.length > longest.length ? chord : longest,
        '');
        const nextChordIndex = line.chords
          .map((chord) => chord.index)
          .filter((chordIndex) => chordIndex > index)
          .sort((a, b) => a - b)[0];
        const distance = nextChordIndex === undefined ? 99 : nextChordIndex - index;
        const reserve = longestChord && distance <= 2
          ? Math.max(0, longestChord.length * 0.58 - distance * 0.62)
          : 0;
        const characterStyle: CSSProperties = reserve > 0
          ? { paddingRight: `${reserve}em` }
          : {};

        return (
          <span
            className={`chord-character${character === ' ' ? ' chord-space' : ''}${isSungIndex(index) ? ' karaoke-character' : ''}`}
            style={characterStyle}
            key={`${index}-${character}`}
          >
            {chords.map((chord, chordIndex) => (
              <span
                className={`chord-marker${isMatched(chord) ? ' chord-matched' : ''}`}
                style={{ bottom: `calc(100% + ${chordIndex * 1.05}em)` }}
                key={`${chord}-${chordIndex}`}
                role="button"
                tabIndex={0}
                onClick={() => onChordClick?.(chord)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') onChordClick?.(chord);
                }}
              >
                {chord}
              </span>
            ))}
            {character}
          </span>
        );
      })}

      {Array.from(chordsByIndex.keys())
        .filter((index) => index >= textCharacters.length)
        .sort((a, b) => a - b)
        .map((index) => (
          <span className="chord-character chord-end-slot" key={`end-${index}`}>
            {chordsByIndex.get(index)?.map((chord, chordIndex) => (
              <span
                className={`chord-marker${isMatched(chord) ? ' chord-matched' : ''}`}
                style={{ bottom: `calc(100% + ${chordIndex * 1.05}em)` }}
                key={`${chord}-${chordIndex}`}
                role="button"
                tabIndex={0}
                onClick={() => onChordClick?.(chord)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') onChordClick?.(chord);
                }}
              >
                {chord}
              </span>
            ))}
          </span>
        ))}

      {line.annotation && <span className="line-annotation">({line.annotation})</span>}
    </div>
  );
}
