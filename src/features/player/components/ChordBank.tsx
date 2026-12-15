import { ChordDiagram } from '@/features/chords/components/ChordDiagram';

interface ChordBankProps {
  chords: string[];
  selectedChord: string | null;
  activeChord: string | null;
  minimized?: boolean;
  onMinimize?: () => void;
  title?: string;
  dragHandle?: boolean;
  mobile?: boolean;
}

export function ChordBank({
  chords,
  selectedChord,
  activeChord,
  minimized = false,
  onMinimize,
  title = 'Banco de acordes',
  dragHandle = false,
  mobile = false,
}: ChordBankProps) {
  return (
    <aside className="chord-bank chord-bank-floating w-full h-full flex flex-col" aria-label="Banco de acordes">
      <header className={dragHandle ? 'window-drag-handle sticky top-0 z-10 bg-[var(--surface-color)] w-full cursor-move select-none border-b rounded-t-xl flex items-center justify-between px-3 py-1.5' : 'floating-window-header w-full'}>
        <strong className="flex items-center gap-2">{dragHandle && <span className="move-icon" aria-hidden="true">⠿</span>}{title}</strong>
        {onMinimize && (
          <button type="button" onClick={onMinimize} aria-label={minimized ? 'Restaurar banco de acordes' : 'Minimizar banco de acordes'}>
            {minimized ? '▢' : '—'}
          </button>
        )}
      </header>
      {!minimized && (
        <div
          className="chord-bank-content"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))',
            gap: '10px',
            alignContent: 'start',
            padding: '12px',
            overflowY: 'auto',
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
          }}
        >
          {chords.map((chord) => (
            <ChordDiagram
              key={chord}
              name={chord}
              highlighted={selectedChord === chord || activeChord === chord}
            />
          ))}
        </div>
      )}
      {mobile && minimized && null}
    </aside>
  );
}
