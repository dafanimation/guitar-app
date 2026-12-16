// ============================================================================
// GuitarAPP · SongPicker (buscador + filtros + agrupación)
// Ubicación: src/features/library/components/SongPicker.tsx
// v1.0.0
// Props:
//   · mode: 'single' (clic = onSelect) | 'multi' (checkboxes = onChange)
//   · Busca en title, artist, key
//   · Filtra por carpeta y por tags (OR)
//   · Agrupa por artist | key | tag | none
//   · Colapsa/expande grupos
//   · onGroupClick(groupBy, value) → opcional; si se pasa, el label del grupo
//     abre una pestaña (LibraryPage); si no, solo colapsa.
// ============================================================================
import { useMemo, useState } from 'react';
import type { Folder, Song } from '@/types/song';

export type GroupBy = 'artist' | 'key' | 'tag' | 'none';

export interface SongPickerProps {
  songs: Song[];
  folders?: Folder[];
  selectedIds?: string[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  onChange?: (ids: string[]) => void;
  mode?: 'single' | 'multi';
  showFolderFilter?: boolean;
  showTagFilter?: boolean;
  showSearch?: boolean;
  initialGroupBy?: GroupBy;
  allowGroupByChange?: boolean;
  placeholder?: string;
  emptyMessage?: string;
  onGroupClick?: (groupBy: GroupBy, value: string) => void;
}

export function SongPicker({
  songs,
  folders = [],
  selectedIds = [],
  activeId = null,
  onSelect,
  onChange,
  mode = 'multi',
  showFolderFilter = true,
  showTagFilter = true,
  showSearch = true,
  initialGroupBy = 'artist',
  allowGroupByChange = true,
  placeholder = 'Buscar por título, artista o tono…',
  emptyMessage = 'Sin resultados',
  onGroupClick,
}: SongPickerProps) {
  const [search, setSearch] = useState('');
  const [groupBy, setGroupBy] = useState<GroupBy>(initialGroupBy);
  const [folderFilter, setFolderFilter] = useState<'all' | 'none' | string>('all');
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const allTags = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => (s.tags ?? []).forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [songs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return songs.filter((s) => {
      if (q) {
        const hay = `${s.title} ${s.artist ?? ''} ${s.key ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (folderFilter === 'none' && s.folderId !== null) return false;
      if (folderFilter !== 'all' && folderFilter !== 'none' && s.folderId !== folderFilter) return false;
      if (tagFilter.length > 0) {
        const hasTag = tagFilter.some((t) => (s.tags ?? []).includes(t));
        if (!hasTag) return false;
      }
      return true;
    });
  }, [songs, search, folderFilter, tagFilter]);   // ← AÑADIR ESTA LÍNEA

  const grouped = useMemo(() => {
    if (groupBy === 'none') return [{ key: '__all__', label: 'Todas', songs: filtered }];
    const map = new Map<string, Song[]>();
    filtered.forEach((s) => {
      let k: string;
      if (groupBy === 'artist') k = s.artist?.trim() || '— Sin artista —';
      else if (groupBy === 'key') k = s.key?.trim() || '— Sin tono —';
      else k = (s.tags ?? [])[0] || '— Sin etiqueta —';
      const arr = map.get(k) ?? [];
      arr.push(s);
      map.set(k, arr);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, arr]) => ({ key: k, label: k, songs: arr }));
  }, [filtered, groupBy]);

  const isSelected = (id: string) => selectedIds.includes(id);

  const toggle = (id: string) => {
    if (mode === 'single') {
      onSelect?.(id);
      return;
    }
    const next = isSelected(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    onChange?.(next);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="song-picker">
      {showSearch && (
        <div className="song-picker-search">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder}
            aria-label="Buscar canciones"
          />
        </div>
      )}

      {(showTagFilter || showFolderFilter || allowGroupByChange) && (
        <div className="song-picker-controls">
          {showFolderFilter && folders.length > 0 && (
            <label>
              <span>Carpeta:</span>
              <select value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
                <option value="all">Todas</option>
                <option value="none">Sin carpeta</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </label>
          )}
          {allowGroupByChange && (
            <label>
              <span>Agrupar por:</span>
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
                <option value="artist">Artista</option>
                <option value="key">Tono</option>
                <option value="tag">Etiqueta</option>
                <option value="none">Sin agrupar</option>
              </select>
            </label>
          )}
        </div>
      )}

      {showTagFilter && allTags.length > 0 && (
        <div className="song-picker-tags">
          {allTags.map((t) => {
            const active = tagFilter.includes(t);
            return (
              <button
                key={t}
                type="button"
                className={`song-picker-tag${active ? ' active' : ''}`}
                onClick={() => {
                  setTagFilter((prev) =>
                    active ? prev.filter((x) => x !== t) : [...prev, t],
                  );
                }}
              >
                {t}
              </button>
            );
          })}
          {tagFilter.length > 0 && (
            <button
              type="button"
              className="song-picker-tag-clear"
              onClick={() => setTagFilter([])}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {filtered.length === 0 && <p className="song-picker-empty">{emptyMessage}</p>}

      {grouped.map((group) => {
        const collapsed = collapsedGroups.has(group.key);
        return (
          <section key={group.key} className="song-picker-group">
            {groupBy !== 'none' && (
              <div className="song-picker-group-header">
                <button
                  type="button"
                  className="group-collapse"
                  onClick={() => toggleGroup(group.key)}
                  aria-label={collapsed ? 'Expandir grupo' : 'Colapsar grupo'}
                  aria-expanded={!collapsed}
                >
                  {collapsed ? '▶' : '▼'}
                </button>
                {onGroupClick ? (
                  <button
                    type="button"
                    className="group-label"
                    onClick={() => onGroupClick(groupBy, group.key)}
                    title="Abrir como pestaña"
                  >
                    <strong>{group.label}</strong>
                    <small>({group.songs.length})</small>
                  </button>
                ) : (
                  <span className="group-label">
                    <strong>{group.label}</strong>
                    <small>({group.songs.length})</small>
                  </span>
                )}
              </div>
            )}
            {!collapsed && (
              <ul className="song-picker-list">
                {group.songs.map((s) => {
                  const selected = isSelected(s.id);
                  const isActive = activeId === s.id;
                  const folder = s.folderId ? folders.find((f) => f.id === s.folderId) : null;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={`song-picker-item${selected ? ' selected' : ''}${isActive ? ' active' : ''}`}
                        onClick={() => toggle(s.id)}
                        aria-pressed={mode === 'multi' ? selected : isActive}
                      >
                        {mode === 'multi' && (
                          <input
                            type="checkbox"
                            checked={selected}
                            readOnly
                            tabIndex={-1}
                            aria-hidden="true"
                          />
                        )}
                        <span className="song-picker-item-main">
                          <strong>{s.title}</strong>
                          <span className="song-picker-item-meta">
                            {s.artist || '—'} · {s.key || '—'} · {s.bpm ?? 120} BPM
                            {folder && <> · <em>{folder.name}</em></>}
                            {(s.tags ?? []).length > 0 && <> · {(s.tags ?? []).join(', ')}</>}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}