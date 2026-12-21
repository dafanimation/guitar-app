import Dexie, { type Table } from 'dexie';
import type { Folder, MidiTrack, Song, Tag } from '@/types/song';

interface MidiBlob {
  id: string;        // mismo que midiTracks.id
  blob: Blob;
  fileName: string;
}

export class GuitarDatabase extends Dexie {
  songs!: Table<Song, string>;
  folders!: Table<Folder, string>;
  tags!: Table<Tag, string>;
  midiTracks!: Table<MidiTrack, string>;
  midiBlobs!: Table<MidiBlob, string>;
  settings!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('guitarapp');

    this.version(1).stores({
      songs: 'id, title, artist, key, updatedAt, syncState',
      settings: 'key',
    });

    this.version(2).stores({
      songs: 'id, title, artist, key, folderId, *tags, updatedAt, syncState',
      folders: 'id, name, order, updatedAt, syncState',
      settings: 'key',
    });

    this.version(3).stores({
      songs: 'id, title, artist, key, folderId, *tags, updatedAt, syncState',
      folders: 'id, name, order, updatedAt, syncState',
      tags: 'id, name, order, updatedAt, syncState',
      settings: 'key',
    });

    // v4: MIDI backing track (metadata + blob local).
    // El blob NO se sincroniza por Dexie; va por Supabase Storage (M2+).
    this.version(4).stores({
      songs: 'id, title, artist, key, folderId, *tags, updatedAt, syncState',
      folders: 'id, name, order, updatedAt, syncState',
      tags: 'id, name, order, updatedAt, syncState',
      midiTracks: 'id, songId, updatedAt, syncState',
      midiBlobs: 'id',
      settings: 'key',
    });
  }
}

export const db = new GuitarDatabase();