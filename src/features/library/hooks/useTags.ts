// ============================================================================
// GuitarAPP · Hook CRUD de etiquetas (registry en Dexie + LWW sync)
// Ubicación: src/features/library/hooks/useTags.ts
// v1.0.0
// Sigue el mismo patrón que useFolders. Pero las etiquetas se aplican
// también a las canciones (cada `song.tags` es un string[] con nombres).
//
// Comportamiento:
//   · createTag(name): añade entrada al registry. No toca canciones.
//   · renameTag(old, new): renombra en registry (si existe) + en todas las
//     canciones que tenían old. Si new ya existe en registry, se fusionan
//     (old se marca como deleted, new queda).
//   · deleteTag(name): marca deleted en registry (si existe) + quita de
//     todas las canciones.
// ============================================================================
import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/db';
import type { Tag } from '@/types/song';

const DEVICE_ID = 'local-device';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  throw new Error('El navegador no soporta generación segura de UUID.');
}

export interface UseTagsResult {
  registry: Tag[];
  loading: boolean;
  createTag: (name: string) => Promise<Tag>;
  renameTag: (oldName: string, newName: string) => Promise<void>;
  deleteTag: (name: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useTags(): UseTagsResult {
  const [registry, setRegistry] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const all = await db.tags.toArray();
    const visible = all.filter((t) => t.syncState !== 'deleted');
    visible.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    setRegistry(visible);
  }, []);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
  }, [refresh]);

  const createTag = useCallback(async (name: string): Promise<Tag> => {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('El nombre no puede estar vacío.');

    // Evitar duplicado por nombre (case-insensitive) en registry
    const existing = registry.find(
      (t) => t.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) {
      throw new Error(`La etiqueta "${trimmed}" ya existe.`);
    }

    // Evitar duplicado también con etiquetas derivadas de canciones
    // (evita crear una entrada registry que duplique "Rock" de una canción)
    const songs = await db.songs.toArray();
    const derived = new Set<string>();
    songs.forEach((s) => (s.tags ?? []).forEach((t) => derived.add(t.toLowerCase())));
    if (derived.has(trimmed.toLowerCase())) {
      throw new Error(`La etiqueta "${trimmed}" ya existe en alguna canción.`);
    }

    const all = await db.tags.toArray();
    const nextOrder = all.reduce((m, t) => Math.max(m, t.order), -1) + 1;
    const now = Date.now();
    const tag: Tag = {
      id: generateId(),
      name: trimmed,
      order: nextOrder,
      createdAt: now,
      updatedAt: now,
      deviceId: DEVICE_ID,
      syncState: 'dirty',
    };
    await db.tags.put(tag);
    await refresh();
    return tag;
  }, [registry, refresh]);

  const renameTag = useCallback(async (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;

    await db.transaction('rw', db.tags, db.songs, async () => {
      const now = Date.now();
      const regOld = await db.tags.where('name').equals(oldName).first();
      const regNew = await db.tags
        .where('name')
        .equalsIgnoreCase(trimmed)
        .first();

      // ── Registry ────────────────────────────────────────────────────
      if (regOld) {
        if (regNew && regNew.id !== regOld.id) {
          // Fusionar: borrar old, dejar new
          await db.tags.update(regOld.id, {
            updatedAt: now,
            syncState: 'deleted',
          });
        } else {
          await db.tags.update(regOld.id, {
            name: trimmed,
            updatedAt: now,
            syncState: 'dirty',
          });
        }
      } else if (!regNew) {
        // No había entrada registry: la creamos para que persista
        await db.tags.put({
          id: generateId(),
          name: trimmed,
          order: 0,
          createdAt: now,
          updatedAt: now,
          deviceId: DEVICE_ID,
          syncState: 'dirty',
        });
      }

      // ── Canciones ───────────────────────────────────────────────────
      const songs = await db.songs.where('tags').equals(oldName).toArray();
      for (const song of songs) {
        const nextTags = Array.from(new Set(
          (song.tags ?? []).map((t) => (t === oldName ? trimmed : t)),
        ));
        await db.songs.update(song.id, {
          tags: nextTags,
          updatedAt: now,
          syncState: 'dirty',
        });
      }
    });

    await refresh();
  }, [refresh]);

  const deleteTag = useCallback(async (name: string) => {
    await db.transaction('rw', db.tags, db.songs, async () => {
      const now = Date.now();

      const regEntry = await db.tags.where('name').equals(name).first();
      if (regEntry) {
        await db.tags.update(regEntry.id, {
          updatedAt: now,
          syncState: 'deleted',
        });
      }

      const songs = await db.songs.where('tags').equals(name).toArray();
      for (const song of songs) {
        const nextTags = (song.tags ?? []).filter((t) => t !== name);
        await db.songs.update(song.id, {
          tags: nextTags,
          updatedAt: now,
          syncState: 'dirty',
        });
      }
    });

    await refresh();
  }, [refresh]);

  return { registry, loading, createTag, renameTag, deleteTag, refresh };
}