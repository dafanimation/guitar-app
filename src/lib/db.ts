/** Dexie database definition for the local-first GuitarAPP data model. */
import Dexie, { type EntityTable } from 'dexie';
import type { Song, SyncState } from '@/types/song';

export type { SyncState } from '@/types/song';

export interface Folder {
  id: string;
  name: string;
  parentId?: string;
  updatedAt: number;
  deviceId: string;
  syncState: SyncState;
}

export interface Setting {
  id: string;
  value: unknown;
  updatedAt: number;
  deviceId: string;
  syncState: SyncState;
}

export class GuitarDatabase extends Dexie {
  songs!: EntityTable<Song, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  settings!: EntityTable<Setting, 'id'>;

  constructor() {
    super('GuitarAPP');
    this.version(2).stores({
      songs: 'id, title, artist, bpm, updatedAt, syncState',
      folders: 'id, name, parentId, updatedAt, syncState',
      settings: 'id, updatedAt, syncState',
    });
  }
}

export const db = new GuitarDatabase();
