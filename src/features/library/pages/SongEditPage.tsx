/** Full-text editor for modifying an existing imported song. */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Song } from '@/types/song';
import { parseSongFile, songToString } from '@/features/library/parser';

export function SongEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [song, setSong] = useState<Song | null>(null);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!id) {
      setLoading(false);
      return;
    }

    void db.songs
      .get(id)
      .then((storedSong) => {
        if (!active) return;
        setSong(storedSong ?? null);
        setText(storedSong ? songToString(storedSong) : '');
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        console.error('No se pudo cargar la canción para editar', loadError);
        if (active) {
          setError('No se pudo cargar la canción.');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  const handleSave = async () => {
    if (!song || !text.trim()) {
      setError('El texto de la canción no puede estar vacío.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const parsed = parseSongFile(text, `${song.title}.txt`);
      if (parsed.sections.length === 0) {
        throw new Error('El formato del texto no es válido');
      }

      const updated: Song = {
        ...parsed,
        id: song.id,
        title: parsed.title || song.title || 'Canción sin título',
        updatedAt: Date.now(),
        syncState: 'dirty',
      };

      await db.songs.put(updated);
      navigate(`/song/${encodeURIComponent(song.id)}`, { replace: true });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <section className="viewer-state"><p>Cargando editor…</p></section>;
  }

  if (!song) {
    return (
      <section className="viewer-state">
        <h1>Canción no encontrada</h1>
        <Link to="/library">Volver a la biblioteca</Link>
      </section>
    );
  }

  return (
    <section className="song-edit-page">
      <header className="song-edit-header">
        <div>
          <p className="eyebrow">Editor de texto</p>
          <h1>{song.title}</h1>
        </div>
        <div className="song-edit-actions">
          <button type="button" className="song-edit-cancel" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}`)}>
            Cancelar
          </button>
          <button type="button" className="song-edit-save" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar Cambios'}
          </button>
        </div>
      </header>

      {error && <p className="song-edit-error" role="alert">{error}</p>}
      <textarea
        className="song-edit-textarea"
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={saving}
        aria-label="Texto editable de la canción"
      />
    </section>
  );
}
