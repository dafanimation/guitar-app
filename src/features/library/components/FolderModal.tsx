// ============================================================================
// GuitarAPP · Modal para crear/renombrar carpeta
// Ubicación: src/features/library/components/FolderModal.tsx
// v1.0.0
// ============================================================================
import { useEffect, useRef, useState } from 'react';

interface FolderModalProps {
  title: string;
  initialName?: string;
  /** Label del input. Default "Nombre de la carpeta". */
  nameLabel?: string;
  onClose: () => void;
  onSubmit: (name: string) => void | Promise<void>;
}

export function FolderModal({ title, initialName = '', onClose, onSubmit }: FolderModalProps) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await onSubmit(trimmed);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="paste-modal-overlay" onClick={onClose}>
      <div
        className="paste-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="paste-modal-header">
          <h2>{title}</h2>
          <button
            type="button"
            className="paste-modal-close"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </header>

        <label className="paste-field">
          <span>Nombre de la carpeta</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
            placeholder="Ej. Clásicos, Boleros, Concierto 2026…"
          />
        </label>

        <div className="paste-modal-actions">
          <button type="button" className="paste-cancel" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="paste-import"
            onClick={() => void submit()}
            disabled={busy || !name.trim()}
          >
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}