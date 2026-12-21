// ============================================================================
// GuitarAPP · Modal de lista de ensayo (rework con SongPicker)
// Ubicación: src/features/practice/components/SetlistModal.tsx
// v2.0.0
// Cambios:
//   · Extraído de PracticePage a componente reutilizable.
//   · Usa SongPicker (buscador + filtros + agrupación + contador).
//   · Avisa de canciones eliminadas de la selección.
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import type { Folder, Song } from '@/types/song';
import type { PracticeSetlist } from '@/features/practice/hooks/usePracticeSetlists';
import { SongPicker } from '@/features/library/components/SongPicker';

interface SetlistModalProps {
  songs: Song[];
  folders?: Folder[];
  initial?: PracticeSetlist;
  onClose: () => void;
  onSave: (name: string, songIds: string[]) => void;
}

export function SetlistModal({ songs, folders = [], initial, onClose, onSave }: SetlistModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [selected, setSelected] = useState<string[]>(initial?.songIds ?? []);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const validSelected = selected.filter((id) => songs.some((s) => s.id === id));
  const missingCount = selected.length - validSelected.length;

  return (
    <div className="paste-modal-overlay" onClick={onClose}>
      <div
        className="paste-modal setlist-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={initial ? 'Editar lista' : 'Nueva lista de ensayo'}
      >
        <header className="paste-modal-header">
          <h2>{initial ? 'Editar lista' : 'Nueva lista de ensayo'}</h2>
          <button type="button" className="paste-modal-close" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>

        <label className="paste-field">
          <span>Nombre</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Concierto sábado"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && name.trim()) {
                onSave(name, validSelected);
              }
            }}
          />
        </label>

        <div className="setlist-modal-picker">
          <SongPicker
            songs={songs}
            folders={folders}
            selectedIds={validSelected}
            onChange={setSelected}
            mode="multi"
            showSearch
            showTagFilter
            showFolderFilter={folders.length > 0}
            initialGroupBy="artist"
            allowGroupByChange
            placeholder="Buscar por título, artista o tono…"
            emptyMessage="Sin canciones que coincidan."
          />
        </div>

        <div className="paste-modal-actions setlist-modal-footer">
          <span className="setlist-selected-count">
            {validSelected.length} seleccionada{validSelected.length === 1 ? '' : 's'}
            {missingCount > 0 && ` · ${missingCount} eliminada${missingCount === 1 ? '' : 's'}`}
          </span>
          <div>
            <button type="button" className="paste-cancel" onClick={onClose}>Cancelar</button>
            <button
              type="button"
              className="paste-import"
              onClick={() => onSave(name, validSelected)}
              disabled={!name.trim()}
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}