/** Modal for pasting song text and importing it through the existing parser. */
import { useEffect, useRef, useState } from 'react';

interface PasteSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (text: string, title: string) => Promise<void>;
}

export function PasteSongModal({ isOpen, onClose, onSuccess }: PasteSongModalProps) {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    window.setTimeout(() => textRef.current?.focus(), 0);

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const pasteFromClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      setError('El portapapeles no está disponible en este navegador.');
      return;
    }

    try {
      setText(await navigator.clipboard.readText());
      setError(null);
    } catch {
      setError('No se pudo leer el portapapeles. Comprueba los permisos del navegador.');
    }
  };

  const handleImport = async () => {
    if (!text.trim()) {
      setError('Pega primero el texto de la canción.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await onSuccess(text, title.trim());
      setText('');
      setTitle('');
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'El formato del texto no es válido');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="paste-modal-overlay" role="presentation" onMouseDown={() => !loading && onClose()}>
      <section
        className="paste-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="paste-modal-header">
          <div>
            <p className="eyebrow">Nueva canción</p>
            <h2 id="paste-modal-title">Pegar texto</h2>
          </div>
          <button type="button" className="paste-modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar">
            ×
          </button>
        </div>

        <label className="paste-field">
          <span>Título (opcional)</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Canción sin título"
            disabled={loading}
          />
        </label>

        <label className="paste-field paste-text-field">
          <span>Contenido</span>
          <textarea
            ref={textRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Pega aquí la letra, acordes y tablaturas de la canción..."
            disabled={loading}
          />
        </label>

        {error && <p className="paste-error" role="alert">{error}</p>}

        <div className="paste-modal-actions">
          <button type="button" className="paste-secondary" onClick={() => void pasteFromClipboard()} disabled={loading}>
            Pegar desde portapapeles
          </button>
          <div>
            <button type="button" className="paste-cancel" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="button" className="paste-import" onClick={() => void handleImport()} disabled={loading}>
              {loading ? 'Analizando…' : 'Analizar e Importar'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
