// ============================================================================
// GuitarAPP · Editor de canción (texto plano)
// Ubicación: src/features/library/pages/SongEditPage.tsx
// v1.4.0
// Cambios:
//   · Sin Tailwind (este proyecto usa styles.css).
//   · Inputs de metadatos + textarea body-only (sin cabeceras duplicadas).
//   · Guardado fiable: reconstruye cabeceras desde inputs + body del textarea,
//     parsea, persiste y navega.
//   · Muestra errores reales si el parser falla.
// ============================================================================
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Song } from '@/types/song';
import { parseSongFile, songToString } from '@/features/library/parser';

const HEADER_PATTERN = /^(?:Título|Titulo|Title|Artista|Artist|Tono|Key)\s*:/i;

/** Elimina cabeceras Título/Artista/Tono del texto (para textarea body-only). */
function stripHeaders(text: string): string {
  return text.split('\n').filter((line) => !HEADER_PATTERN.test(line.trim())).join('\n');
}

export function SongEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [song, setSong] = useState<Song | null>(null);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [key, setKey] = useState('');
  const [bpm, setBpm] = useState('120');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!id) { setLoading(false); return; }
    void db.songs.get(id).then((stored) => {
      if (!active) return;
      setSong(stored ?? null);
      setText(stored ? stripHeaders(songToString(stored)) : '');
      setTitle(stored?.title ?? '');
      setArtist(stored?.artist ?? '');
      setKey(stored?.key ?? '');
      setBpm(stored?.bpm?.toString() ?? '120');
      setLoading(false);
    }).catch((err: unknown) => {
      console.error('No se pudo cargar la canción para editar', err);
      if (active) { setError('No se pudo cargar la canción.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [id]);

  const handleSave = async () => {
    if (!song) return;
    if (!text.trim()) {
      setError('El texto de la canción no puede estar vacío.');
      return;
    }
    setSaving(true);
    setError(null);

    try {
      // Reconstruye cabeceras desde inputs + body del textarea
      const headerLines: string[] = [];
      if (title.trim()) headerLines.push(`Título: ${title.trim()}`);
      if (artist.trim()) headerLines.push(`Artista: ${artist.trim()}`);
      if (key.trim()) headerLines.push(`Tono: ${key.trim()}`);
      const fullText = [...headerLines, '', text.trim()].join('\n');

      const parsed = parseSongFile(fullText, `${title.trim() || song.title}.txt`);
      if (parsed.sections.length === 0) {
        throw new Error('El formato del texto no es válido. Debe contener al menos una sección o una línea de letra.');
      }

      const updated: Song = {
        ...parsed,
        id: song.id,
        title: title.trim() || parsed.title || song.title || 'Canción sin título',
        artist: artist.trim(),
        key: key.trim(),
        bpm: Math.min(240, Math.max(40, Number(bpm) || 120)),
        updatedAt: Date.now(),
        syncState: 'dirty',
        deviceId: song.deviceId,
        transposeOffset: song.transposeOffset ?? 0,
        capo: song.capo,
        chordVariants: song.chordVariants ?? {},
      };

      await db.songs.put(updated);
      navigate(`/song/${encodeURIComponent(song.id)}`, { replace: true });
    } catch (saveError) {
      console.error('Error guardando canción', saveError);
      setError(saveError instanceof Error ? saveError.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!song) return;
    if (!window.confirm(`¿Eliminar "${song.title}" de este dispositivo y de la nube?`)) return;
    setDeleting(true);
    setError(null);
    try {
      await db.songs.put({ ...song, updatedAt: Date.now(), syncState: 'deleted' });
      navigate('/library', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la canción.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <section className="viewer-state"><p>Cargando editor…</p></section>;
  if (!song) return (
    <section className="viewer-state">
      <h1>Canción no encontrada</h1>
      <Link to="/library">Volver a la biblioteca</Link>
    </section>
  );

  return (
    <section className="song-edit-page">
      <header className="song-edit-header">
        <div>
          <p className="eyebrow">Editor de texto</p>
          <h1>{title || song.title}</h1>
        </div>
        <div className="editor-actions">
          <button
            type="button"
            className="paste-cancel"
            onClick={() => navigate(`/song/${encodeURIComponent(song.id)}`)}
            disabled={saving}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="paste-import"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
          <button
            type="button"
            className="record-button"
            onClick={() => void handleDelete()}
            disabled={saving || deleting}
          >
            {deleting ? 'Eliminando…' : 'Eliminar'}
          </button>
        </div>
      </header>

      {error && <p className="practice-error" role="alert">{error}</p>}

      <div className="editor-grid">
        <label className="editor-field">
          <span>Título</span>
          <input className="song-edit-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="editor-field">
          <span>Artista</span>
          <input className="song-edit-input" value={artist} onChange={(e) => setArtist(e.target.value)} />
        </label>
        <label className="editor-field">
          <span>Tono</span>
          <input className="song-edit-input" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        <label className="editor-field">
          <span>BPM</span>
          <input
            className="song-edit-input"
            type="number"
            min={40}
            max={240}
            value={bpm}
            onChange={(e) => setBpm(e.target.value)}
          />
        </label>
      </div>

      <textarea
        className="song-edit-textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={saving}
        aria-label="Texto editable de la canción (sin cabeceras)"
        placeholder="[Tab - Intro]&#10;E|--...&#10;&#10;[Primera Parte]&#10;Em ..."
      />
    </section>
  );
}