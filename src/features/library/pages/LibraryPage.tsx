// ============================================================================
// GuitarAPP · Biblioteca (pestañas tipo navegador + filtros + carpetas + tags)
// Ubicación: src/features/library/pages/LibraryPage.tsx
// v2.1.0
// Cambios:
//   · Sidebar "Etiquetas" con + / ✎ / ✕ (mismo UX que carpetas).
//   · Empty state para "Etiquetas" cuando no hay ninguna.
//   · Handler `handleDeleteTag` con confirmación y conteo.
//   · Usa `tagCounts` (mapa precomputado) para mostrar conteos.
//   · Modales FolderModal reutilizados con `nameLabel`.
//   · `reloadSongs` tras rename/delete de etiqueta para refrescar UI.
// ============================================================================
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Folder, Song } from '@/types/song';
import { parseSongFile } from '@/features/library/parser';
import { PasteSongModal } from '@/features/library/components/PasteSongModal';
import { FolderModal } from '@/features/library/components/FolderModal';
import { SongPicker, type GroupBy } from '@/features/library/components/SongPicker';
import { useFolders } from '@/features/library/hooks/useFolders';
import { usePracticeSetlists, type PracticeSetlist } from '@/features/practice/hooks/usePracticeSetlists';
import { SetlistModal } from '@/features/practice/components/SetlistModal';
import { useTags } from '@/features/library/hooks/useTags';

type TabKind = 'all' | 'artist' | 'key' | 'tag' | 'folder';

interface LibraryTab {
  id: string;
  kind: TabKind;
  label: string;
  value: string;
}

const TABS_KEY = 'guitarapp-library-tabs-v1';
const NONE = '__none__';

function nextTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadTabs(): LibraryTab[] {
  try {
    const raw = localStorage.getItem(TABS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((t) =>
      t && typeof t.id === 'string' && typeof t.kind === 'string'
      && typeof t.label === 'string' && typeof t.value === 'string',
    );
  } catch {
    return [];
  }
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsText(file);
  });
}

export function LibraryPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [songs, setSongs] = useState<Song[]>([]);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [newSetlistOpen, setNewSetlistOpen] = useState(false);
  const [editSetlist, setEditSetlist] = useState<PracticeSetlist | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] = useState<Folder | null>(null);
  const [newTagOpen, setNewTagOpen] = useState(false);
  const [renameTagTarget, setRenameTagTarget] = useState<string | null>(null);
  const [tabs, setTabs] = useState<LibraryTab[]>(loadTabs);
  const [activeTabId, setActiveTabId] = useState<string>('all');

  const { folders, createFolder, renameFolder, deleteFolder } = useFolders();
  const { registry, createTag, renameTag, deleteTag } = useTags();
  const { setlists, createSetlist, updateSetlist, deleteSetlist } = usePracticeSetlists();

  // Carga canciones
  useEffect(() => {
    let active = true;
    void db.songs.toArray().then((stored) => {
      if (active) setSongs(stored);
    }).catch((err) => console.error('No se pudo cargar la biblioteca', err));
    return () => { active = false; };
  }, []);

  const reloadSongs = useCallback(async () => {
    const list = await db.songs.toArray();
    setSongs(list);
  }, []);

  // Persistir pestañas
  useEffect(() => {
    try { localStorage.setItem(TABS_KEY, JSON.stringify(tabs)); } catch { /* ignore */ }
  }, [tabs]);

  // Etiquetas únicas = union(registry, derivadas de canciones)
  const allTags = useMemo(() => {
    const set = new Set<string>();
    registry.forEach((t) => set.add(t.name));
    songs.forEach((s) => (s.tags ?? []).forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [registry, songs]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    songs.forEach((s) => (s.tags ?? []).forEach((t) =>
      counts.set(t, (counts.get(t) ?? 0) + 1)));
    return counts;
  }, [songs]);

  // ── Gestión de pestañas ──────────────────────────────────────────────
  const addOrActivateTab = useCallback((kind: TabKind, label: string, value: string) => {
    setTabs((prev) => {
      const existing = prev.find((t) => t.kind === kind && t.value === value);
      if (existing) {
        setActiveTabId(existing.id);
        return prev;
      }
      const id = nextTabId();
      setActiveTabId(id);
      return [...prev, { id, kind, label, value }];
    });
  }, []);

  const closeTab = useCallback((id: string) => {
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      setActiveTabId((curr) => {
        if (curr !== id) return curr;
        return next.length > 0 ? next[next.length - 1].id : 'all';
      });
      return next;
    });
  }, []);

  const activeTab = activeTabId === 'all'
    ? null
    : tabs.find((t) => t.id === activeTabId) ?? null;

  // Canciones visibles según pestaña activa
  const visibleSongs = useMemo(() => {
    if (!activeTab) return songs;
    if (activeTab.kind === 'artist') {
      return songs.filter((s) => (s.artist?.trim() || '— Sin artista —') === activeTab.value);
    }
    if (activeTab.kind === 'key') {
      return songs.filter((s) => (s.key?.trim() || '— Sin tono —') === activeTab.value);
    }
    if (activeTab.kind === 'tag') {
      return songs.filter((s) => (s.tags ?? []).includes(activeTab.value));
    }
    if (activeTab.kind === 'folder') {
      if (activeTab.value === NONE) return songs.filter((s) => !s.folderId);
      return songs.filter((s) => s.folderId === activeTab.value);
    }
    return songs;
  }, [songs, activeTab]);

  // ── Handlers ─────────────────────────────────────────────────────────
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    const imported: Song[] = [];
    for (const file of Array.from(files)) {
      try {
        const text = await readTextFile(file);
        const song = parseSongFile(text, file.name);
        await db.songs.put(song);
        imported.push(song);
      } catch (err) {
        console.error('No se pudo importar', file.name, err);
      }
    }
    if (imported.length > 0) {
      const list = await db.songs.toArray();
      setSongs(list);
      setSuccessMessage(`${imported.length} canción(es) importada(s).`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGroupClick = (groupBy: GroupBy, value: string) => {
    if (groupBy === 'artist' || groupBy === 'key' || groupBy === 'tag') {
      addOrActivateTab(groupBy, value, value);
    }
  };

  const handleDeleteTag = async (tagName: string) => {
    const count = tagCounts.get(tagName) ?? 0;
    const msg = count > 0
      ? `¿Eliminar la etiqueta "${tagName}" de ${count} canción${count === 1 ? '' : 'es'}?`
      : `¿Eliminar la etiqueta "${tagName}"?`;
    if (!window.confirm(msg)) return;
    await deleteTag(tagName);
    await reloadSongs();
    // Si había una pestaña abierta de esa etiqueta, cerrarla
    const tab = tabs.find((t) => t.kind === 'tag' && t.value === tagName);
    if (tab) closeTab(tab.id);
  };

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <section className="page library-page">
      <header className="library-header">
        <div>
          <p className="eyebrow">Colección personal</p>
          <h1>Biblioteca</h1>
        </div>
        <div className="library-actions">
          <button type="button" onClick={() => fileInputRef.current?.click()}>Importar .txt</button>
          <button type="button" className="paste-text-button" onClick={() => setPasteModalOpen(true)}>Pegar Texto</button>
          <button type="button" onClick={() => setNewSetlistOpen(true)}>＋ Nueva lista</button>
          <button type="button" onClick={() => setNewFolderOpen(true)}>＋ Nueva carpeta</button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>
      </header>

      {successMessage && (
        <div className="success-message" role="status">{successMessage}</div>
      )}

      {/* Barra de pestañas */}
      <div className="library-tabs" role="tablist">
        <button
          type="button"
          className={`library-tab${activeTabId === 'all' ? ' active' : ''}`}
          role="tab"
          aria-selected={activeTabId === 'all'}
          onClick={() => setActiveTabId('all')}
        >
          Biblioteca
        </button>
        {tabs.map((t) => (
          <div key={t.id} className={`library-tab-wrapper${activeTabId === t.id ? ' active' : ''}`}>
            <button
              type="button"
              className="library-tab"
              role="tab"
              aria-selected={activeTabId === t.id}
              onClick={() => setActiveTabId(t.id)}
              title={t.label}
            >
              {t.label}
            </button>
            <button
              type="button"
              className="library-tab-close"
              onClick={() => closeTab(t.id)}
              aria-label={`Cerrar ${t.label}`}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="library-content">
        {/* Sidebar */}
        <aside className="library-sidebar">
          {/* Carpetas */}
          <section className="library-sidebar-section">
            <header className="library-sidebar-header">
              <strong>Carpetas</strong>
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                aria-label="Nueva carpeta"
                title="Nueva carpeta"
              >
                ＋
              </button>
            </header>
            <ul className="library-sidebar-list">
              <li>
                <button
                  type="button"
                  className={`sidebar-item${activeTabId === 'all' ? ' active' : ''}`}
                  onClick={() => setActiveTabId('all')}
                >
                  Todas <small>({songs.length})</small>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="sidebar-item"
                  onClick={() => addOrActivateTab('folder', 'Sin carpeta', NONE)}
                >
                  Sin carpeta <small>({songs.filter((s) => !s.folderId).length})</small>
                </button>
              </li>
              {folders.map((f) => (
                <li key={f.id}>
                  <div className="sidebar-item-wrapper">
                    <button
                      type="button"
                      className={`sidebar-item${activeTab?.kind === 'folder' && activeTab.value === f.id ? ' active' : ''}`}
                      onClick={() => addOrActivateTab('folder', f.name, f.id)}
                    >
                      {f.name} <small>({songs.filter((s) => s.folderId === f.id).length})</small>
                    </button>
                    <button
                      type="button"
                      className="sidebar-item-action"
                      onClick={() => setRenameFolderTarget(f)}
                      aria-label={`Renombrar ${f.name}`}
                      title="Renombrar"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="sidebar-item-action danger"
                      onClick={async () => {
                        if (window.confirm(`¿Borrar la carpeta "${f.name}"? Las canciones pasarán a "Sin carpeta".`)) {
                          await deleteFolder(f.id);
                          await reloadSongs();
                          const tab = tabs.find((t) => t.kind === 'folder' && t.value === f.id);
                          if (tab) closeTab(tab.id);
                        }
                      }}
                      aria-label={`Borrar ${f.name}`}
                      title="Borrar"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Etiquetas */}
          <section className="library-sidebar-section">
            <header className="library-sidebar-header">
              <strong>Etiquetas</strong>
              <button
                type="button"
                onClick={() => setNewTagOpen(true)}
                aria-label="Nueva etiqueta"
                title="Nueva etiqueta"
              >
                ＋
              </button>
            </header>
            <ul className="library-sidebar-list">
              {allTags.length === 0 && (
                <li>
                  <p className="practice-muted" style={{ padding: '8px 12px', margin: 0, fontSize: '0.78rem' }}>
                    Sin etiquetas. Pulsa ＋ para crear.
                  </p>
                </li>
              )}
              {allTags.map((tag) => {
                const count = tagCounts.get(tag) ?? 0;
                return (
                  <li key={tag}>
                    <div className="sidebar-item-wrapper">
                      <button
                        type="button"
                        className={`sidebar-item sidebar-tag${activeTab?.kind === 'tag' && activeTab.value === tag ? ' active' : ''}`}
                        onClick={() => addOrActivateTab('tag', tag, tag)}
                      >
                        {tag} <small>({count})</small>
                      </button>
                      <button
                        type="button"
                        className="sidebar-item-action"
                        onClick={() => setRenameTagTarget(tag)}
                        aria-label={`Renombrar ${tag}`}
                        title="Renombrar"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="sidebar-item-action danger"
                        onClick={() => void handleDeleteTag(tag)}
                        aria-label={`Borrar ${tag}`}
                        title="Borrar"
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>

        {/* Listado principal */}
        <div className="library-main">
          <SongPicker
            songs={visibleSongs}
            folders={folders}
            mode="single"
            activeId={null}
            onSelect={(id) => navigate(`/song/${encodeURIComponent(id)}`)}
            showSearch
            showTagFilter
            showFolderFilter={!activeTab || activeTab.kind !== 'folder'}
            initialGroupBy={activeTab ? 'none' : 'artist'}
            allowGroupByChange={!activeTab}
            placeholder="Buscar por título, artista o tono…"
            emptyMessage="No hay canciones que coincidan."
            onGroupClick={handleGroupClick}
          />
        </div>
      </div>

      {/* Listas de ensayo */}
      <section className="library-setlists">
        <header className="library-setlists-header">
          <h2>Listas de ensayo</h2>
          <button type="button" onClick={() => setNewSetlistOpen(true)}>＋ Nueva lista</button>
        </header>
        {setlists.length === 0 ? (
          <p className="practice-muted">Aún no hay listas. Pulsa "＋ Nueva lista" para crear una.</p>
        ) : (
          <div className="library-setlist-list">
            {setlists.map((sl) => (
              <article key={sl.id} className="library-setlist-card">
                <div className="library-setlist-info">
                  <strong>{sl.name}</strong>
                  <span>{sl.songIds.length} canción{sl.songIds.length === 1 ? '' : 'es'}</span>
                </div>
                <div className="library-setlist-actions">
                  <button type="button" onClick={() => setEditSetlist(sl)} title="Editar">✎</button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`¿Eliminar la lista "${sl.name}"?`)) {
                        deleteSetlist(sl.id);
                      }
                    }}
                    title="Eliminar"
                  >
                    ✕
                  </button>
                  <button type="button" onClick={() => navigate('/practice')} title="Practicar">▶</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ── Modales ─────────────────────────────────────────────────── */}
      {pasteModalOpen && (
        <PasteSongModal
          isOpen={pasteModalOpen}
          onClose={() => setPasteModalOpen(false)}
          onSuccess={async () => {
            const list = await db.songs.toArray();
            setSongs(list);
            setPasteModalOpen(false);
            setSuccessMessage('Canción importada correctamente.');
            setTimeout(() => setSuccessMessage(null), 3000);
          }}
        />
      )}

      {newFolderOpen && (
        <FolderModal
          title="Nueva carpeta"
          onClose={() => setNewFolderOpen(false)}
          onSubmit={async (name) => { await createFolder(name); }}
        />
      )}
      {renameFolderTarget && (
        <FolderModal
          title="Renombrar carpeta"
          initialName={renameFolderTarget.name}
          onClose={() => setRenameFolderTarget(null)}
          onSubmit={async (name) => { await renameFolder(renameFolderTarget.id, name); }}
        />
      )}

      {newTagOpen && (
        <FolderModal
          title="Nueva etiqueta"
          nameLabel="Nombre de la etiqueta"
          onClose={() => setNewTagOpen(false)}
          onSubmit={async (name) => { await createTag(name); }}
        />
      )}
      {renameTagTarget && (
        <FolderModal
          title="Renombrar etiqueta"
          nameLabel="Nuevo nombre"
          initialName={renameTagTarget}
          onClose={() => setRenameTagTarget(null)}
          onSubmit={async (name) => {
            await renameTag(renameTagTarget, name);
            await reloadSongs();
          }}
        />
      )}

      {newSetlistOpen && (
        <SetlistModal
          songs={songs}
          folders={folders}
          onClose={() => setNewSetlistOpen(false)}
          onSave={(name, ids) => { createSetlist(name, ids); setNewSetlistOpen(false); }}
        />
      )}
      {editSetlist && (
        <SetlistModal
          songs={songs}
          folders={folders}
          initial={editSetlist}
          onClose={() => setEditSetlist(null)}
          onSave={(name, ids) => { updateSetlist(editSetlist.id, name, ids); setEditSetlist(null); }}
        />
      )}
    </section>
  );
}