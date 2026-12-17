// ============================================================================
// GuitarAPP · Editor de canción (texto plano + tags + carpeta)
// Ubicación: src/features/library/pages/SongEditPage.tsx
// v2.1.0
// Cambios:
//   · Autocomplete de etiquetas incluye las del registry (db.tags) + las
//     derivadas de canciones + las semillas.
//   · Dropdown completo al enfocar el input vacío (hasta 12 sugerencias).
//   · onMouseDown con preventDefault en las sugerencias para evitar que
//     el onBlur del input cierre el dropdown antes del click.
// ============================================================================
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Song } from '@/types/song';
import { parseSongFile, songToString } from '@/features/library/parser';
import { useFolders } from '@/features/library/hooks/useFolders';
import { FolderModal } from '@/features/library/components/FolderModal';
import { MidiUploader } from '@/features/midi/components/MidiUploader';

const HEADER_PATTERN = /^(?:Título|Titulo|Title|Artista|Artist|Tono|Key)\s*:/i;

/** Semilla de etiquetas iniciales (se muestran como sugerencia al añadir). */
const TAG_SEEDS = ['Rock', 'Pop', 'Bolero', 'Balada', 'Bossa', 'Blues', 'Jazz', 'Folk', 'Otro'];

function stripHeaders(text: string): string {
  return text.split('\n').filter((line) => !HEADER_PATTERN.test(line.trim())).join('\n');
}

/** Normaliza el nombre de una etiqueta: trim + primera letra mayúscula. */
function normalizeTag(raw: string): string {
  const t = raw.trim().replace(/\s+/g, ' ');
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function SongEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { folders, createFolder } = useFolders();

  const [song, setSong] = useState<Song | null>(null);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [key, setKey] = useState('');
  const [bpm, setBpm] = useState('120');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [knownTags, setKnownTags] = useState<string[]>(TAG_SEEDS);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);

  const tagInputRef = useRef<HTMLInputElement>(null);

  // ── Carga inicial ────────────────────────────────────────────────────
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
      setFolderId(stored?.folderId ?? null);
      setTags(Array.isArray(stored?.tags) ? [...stored.tags] : []);
      setLoading(false);
    }).catch((err) => {
      console.error('No se pudo cargar la canción para editar', err);
      if (active) { setError('No se pudo cargar la canción.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [id]);

  // Recolecta etiquetas: semillas + registry (db.tags) + derivadas de canciones
  useEffect(() => {
    void Promise.all([db.songs.toArray(), db.tags.toArray()])
      .then(([allSongs, allTags]) => {
        const set = new Set<string>(TAG_SEEDS);
        allSongs.forEach((s) => (s.tags ?? []).forEach((t) => set.add(t)));
        allTags
          .filter((t) => t.syncState !== 'deleted')
          .forEach((t) => set.add(t.name));
        setKnownTags(Array.from(set).sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => { /* ignore */ });
  }, []);

  // ── Tags: añadir / quitar ────────────────────────────────────────────
  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (!tag) return;
    setTags((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
    setTagInput('');
    tagInputRef.current?.focus();
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const onTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  // Sugerencias de autocompletado
  // - Input vacío: top 12 de las disponibles (dropdown al enfocar)
  // - Input con texto: las que empiezan por el texto (top 6)
  const suggestions = useMemo(() => {
    const q = tagInput.trim().toLowerCase();
    const base = knownTags.filter((t) => !tags.includes(t));
    if (!q) return base.slice(0, 12);
    return base.filter((t) => t.toLowerCase().startsWith(q)).slice(0, 6);
  }, [tagInput, knownTags, tags]);

  // ── Guardar ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!song) return;
    if (!text.trim()) {
      setError('El texto de la canción no puede estar vacío.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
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
        folderId,
        tags,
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

  // ── Guards ───────────────────────────────────────────────────────────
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

      {/* ── Carpeta + Tags ─────────────────────────────────────────── */}
      <div className="editor-grid editor-grid-2">
        <label className="editor-field">
          <span>Carpeta</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <select
              className="song-edit-input"
              value={folderId ?? ''}
              onChange={(e) => setFolderId(e.target.value || null)}
            >
              <option value="">— Sin carpeta —</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <button type="button" onClick={() => setNewFolderOpen(true)} title="Crear nueva carpeta">
              ＋
            </button>
          </div>
        </label>

        <div className="editor-field">
          <span>Etiquetas</span>
          <div className="tag-editor">
            {tags.map((tag) => (
              <span key={tag} className="tag-chip">
                {tag}
                <button type="button" onClick={() => removeTag(tag)} aria-label={`Quitar ${tag}`}>×</button>
              </span>
            ))}
            <input
              ref={tagInputRef}
              className="tag-input"
              placeholder="Escribir o elegir etiqueta…"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={onTagKeyDown}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => {
                // Cerrar el dropdown con retardo para permitir click en sugerencia
                setTimeout(() => setShowSuggestions(false), 150);
                if (tagInput.trim()) addTag(tagInput);
              }}
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="tag-suggestions">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onMouseDown={(e) => {
                      // preventDefault evita que el input pierda foco antes
                      // de que el click llegue al botón → evita que el
                      // onBlur cierre el dropdown antes del click.
                      e.preventDefault();
                      addTag(s);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      

            {/* ── MIDI backing track (M1/M2) ─────────────────────────── */}
      <div className="editor-field" style={{ marginBottom: 12 }}>
        <span>MIDI backing track (opcional)</span>
        <MidiUploader songId={song.id} />
      </div>

      <textarea
        className="song-edit-textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={saving}
        aria-label="Texto editable de la canción (sin cabeceras)"
        placeholder="[Tab - Intro]&#10;E|--...&#10;&#10;[Primera Parte]&#10;Em ..."
      />

      {newFolderOpen && (
        <FolderModal
          title="Nueva carpeta"
          onClose={() => setNewFolderOpen(false)}
          onSubmit={async (name) => {
            const folder = await createFolder(name);
            setFolderId(folder.id);
          }}
        />
      )}
    </section>
  );
}