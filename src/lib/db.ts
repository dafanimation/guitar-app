import Dexie, { type Table } from 'dexie';
import type { Folder, Song } from '@/types/song';

export class GuitarDatabase extends Dexie {
  songs!: Table<Song, string>;
  folders!: Table<Folder, string>;
  settings!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('guitarapp');

    // v1 (ya existente en tu código)
    this.version(1).stores({
      songs: 'id, title, artist, key, updatedAt, syncState',
      settings: 'key',
    });

    // v2: añade folders, y agrega índices folderId y *tags (multientrada).
    // Dexie exige el esquema completo en cada versión.
    this.version(2).stores({
      songs: 'id, title, artist, key, folderId, *tags, updatedAt, syncState',
      folders: 'id, name, order, updatedAt, syncState',
      settings: 'key',
    });
  }
}

export const db = new GuitarDatabase();