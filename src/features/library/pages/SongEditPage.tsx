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
        setTitle(storedSong?.title ?? '');
        setArtist(storedSong?.artist ?? '');
        setKey(storedSong?.key ?? '');
        setBpm(storedSong?.bpm?.toString() ?? '120');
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
        title: title.trim() || parsed.title || song.title || 'Canción sin título',
        artist: artist.trim(),
        key: key.trim(),
        bpm: Math.min(240, Math.max(40, Number(bpm) || 120)),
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

  const handleDelete = async () => {
    if (!song) return;
    if (!window.confirm(`¿Eliminar "${song.title}" de este dispositivo y de la nube?`)) return;

    setDeleting(true);
    setError(null);
    try {
      await db.songs.put({
        ...song,
        updatedAt: Date.now(),
        syncState: 'deleted',
      });
      navigate('/library', { replace: true });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar la canción.');
    } finally {
      setDeleting(false);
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
    <section className="song-edit-page max-w-6xl mx-auto w-full px-4 py-6">
      <header className="song-edit-header mb-4">
        <div>
          <p className="eyebrow">Editor de texto</p>
          <h1 className="mb-0">{title || song.title}</h1>
        </div>
        <div className="song-edit-actions">
          <button type="button" className="song-edit-cancel" onClick={() => navigate(`/song/${encodeURIComponent(song.id)}`)}>Cancelar</button>
          <button type="button" className="song-edit-save" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</button>
          <button type="button" className="song-edit-delete" onClick={() => void handleDelete()} disabled={saving || deleting}>{deleting ? 'Eliminando…' : 'Eliminar'}</button>
        </div>
      </header>

      {error && <p className="song-edit-error" role="alert">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
        <label className="grid gap-1"><span>Título</span><input className="song-edit-input" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label className="grid gap-1"><span>Artista</span><input className="song-edit-input" value={artist} onChange={(event) => setArtist(event.target.value)} /></label>
        <label className="grid gap-1"><span>Tono</span><input className="song-edit-input" value={key} onChange={(event) => setKey(event.target.value)} /></label>
        <label className="grid gap-1"><span>BPM</span><input className="song-edit-input" type="number" min="40" max="240" value={bpm} onChange={(event) => setBpm(event.target.value)} /></label>
      </div>

      <textarea
        className="song-edit-textarea w-full min-h-[60vh] font-mono text-sm leading-relaxed p-4 rounded-lg border bg-[var(--surface-color)] text-[var(--text-color)] resize-y"
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={saving}
        aria-label="Texto editable de la canción"
      />
    </section>
  );
}
