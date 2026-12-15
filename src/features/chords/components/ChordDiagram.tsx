/** Descripcion: Diagrama SVG responsivo para acordes de guitarra con variaciones alternativas. 
 * Version: 1.0. 
 * Ubicacion: src/features/chords/components/ChordDiagram.tsx
 * 
 * Mejoras:  */
/** Responsive SVG guitar chord diagram with alternate variations. */
import { useEffect, useState } from 'react';
import { findChordEntry, type ChordVariation } from '@/features/chords/chordDictionary';

interface ChordDiagramProps {
  name: string;
  variantId?: string;
  highlighted?: boolean;
}

export function ChordDiagram({ name, variantId, highlighted = false }: ChordDiagramProps) {
  const entry = findChordEntry(name);
  const [variantIndex, setVariantIndex] = useState(0);

  useEffect(() => {
    if (!entry) return;
    const found = variantId
      ? entry.variations.findIndex((variation) => variation.id === variantId)
      : -1;
    setVariantIndex(found >= 0 ? found : 0);
  }, [entry, variantId]);

  if (!entry) {
    return (
      <div className={`chord-diagram chord-diagram-unknown${highlighted ? ' highlighted' : ''}`}>
        <strong>{name}</strong>
        <span>Sin diagrama</span>
      </div>
    );
  }

  const variation: ChordVariation = entry.variations[variantIndex] ?? entry.variations[0];
  const left = 18;
  const right = 138;
  const top = 24;
  const bottom = 136;

  return (
    <div className={`chord-diagram${highlighted ? ' highlighted' : ''}`}>
      <strong className="chord-diagram-name">{entry.name}</strong>
      <svg width="100%" height="auto" viewBox="0 0 156 150" preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Diagrama del acorde ${entry.name}`}>
        {[0, 1, 2, 3, 4, 5].map((stringIndex) => {
          const x = left + (stringIndex * (right - left)) / 5;
          return <line key={`string-${stringIndex}`} x1={x} y1={top} x2={x} y2={bottom} className="chord-string" />;
        })}
        {[0, 1, 2, 3, 4, 5].map((fretIndex) => {
          const y = top + (fretIndex * (bottom - top)) / 5;
          return <line key={`fret-${fretIndex}`} x1={left} y1={y} x2={right} y2={y} className="chord-fret" />;
        })}

        {variation.frets.map((fret, stringIndex) => {
          const x = left + (stringIndex * (right - left)) / 5;
          if (fret === 'x') {
            return <text key={stringIndex} x={x} y={16} textAnchor="middle" className="chord-symbol">×</text>;
          }
          if (fret === 0) {
            return <circle key={stringIndex} cx={x} cy={12} r={4} className="chord-open" />;
          }

          const fretPosition = fret === 0 ? 0 : fret - (variation.baseFret ? variation.baseFret - 1 : 0);
          const y = top + ((fretPosition - 0.5) * (bottom - top)) / 5;
          const finger = variation.fingers[stringIndex] ?? 0;
          return (
            <g key={stringIndex}>
              <circle cx={x} cy={y} r={7} className="chord-dot" />
              {finger > 0 && <text x={x} y={y + 3.5} textAnchor="middle" className="chord-finger">{finger}</text>}
            </g>
          );
        })}
        {variation.baseFret && variation.baseFret > 1 && (
          <text x={left - 10} y={top + 12} textAnchor="end" className="chord-base-fret">{variation.baseFret}</text>
        )}
      </svg>

      {entry.variations.length > 1 && (
        <button
          type="button"
          className="chord-variation-button"
          onClick={() => setVariantIndex((current) => (current + 1) % entry.variations.length)}
        >
          {variantIndex + 1}/{entry.variations.length}
        </button>
      )}
    </div>
  );
}
