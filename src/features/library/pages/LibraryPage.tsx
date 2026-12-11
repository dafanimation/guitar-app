/** Library screen for importing and listing parsed songs. */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { db } from '@/lib/db';
import type { Song } from '@/types/song';
import { parseSongFile } from '@/features/library/parser';
import { PasteSongModal } from '@/features/library/components/PasteSongModal';

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsText(file);
  });
}

export function LibraryPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void db.songs
      .toArray()
      .then((storedSongs) => {
        if (active) setSongs(storedSongs);
      })
      .catch((error: unknown) => console.error('No se pudo cargar la biblioteca', error));

    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);

    for (const file of files) {
      try {
        const content = await readTextFile(file);
        const song = parseSongFile(content, file.name);
        await db.songs.put(song);
        console.log('Canción importada', song);
        setSongs((current) => {
          const others = current.filter((item) => item.id !== song.id);
          return [song, ...others];
        });
        setSuccessMessage(`Canción importada: ${song.title}`);
      } catch (error) {
        console.error(`No se pudo importar ${file.name}`, error);
        setSuccessMessage(`Error al importar ${file.name}`);
      }
    }

    event.target.value = '';
  };

  const handlePastedSong = async (text: string, title: string) => {
    if (!text.trim()) throw new Error('Pega primero el texto de la canción.');

    try {
      const parsed = parseSongFile(text, 'pegado.txt');
      const validSections = parsed.sections.filter((section) =>
        section.lines.length > 0 || section.label.trim().length > 0,
      );

      if (validSections.length === 0) {
        throw new Error('El formato del texto no es válido');
      }

      const importedSong: Song = {
        ...parsed,
        title: title || parsed.title.trim() || 'Canción sin título',
        updatedAt: Date.now(),
      };

      await db.songs.put(importedSong);
      const refreshed = await db.songs.toArray();
      setSongs(refreshed.sort((a, b) => b.updatedAt - a.updatedAt));
      setSuccessMessage(`“${importedSong.title}” importada correctamente`);
      setPasteModalOpen(false);
      window.setTimeout(() => setSuccessMessage(null), 3500);
    } catch (error) {
      if (error instanceof Error && error.message === 'El formato del texto no es válido') {
        throw error;
      }
      throw new Error('El formato del texto no es válido');
    }
  };

  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Colección personal</p>
          <h1>Biblioteca</h1>
        </div>
        <div className="library-actions">
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            Importar .txt
          </button>
          <button type="button" className="paste-text-button" onClick={() => setPasteModalOpen(true)}>
            Pegar Texto
          </button>
        </div>
      </div>
      <input
        ref={fileInputRef}
        className="visually-hidden"
        type="file"
        multiple
        accept=".txt"
        aria-label="Importar archivos de canciones"
        onChange={(event) => void handleFileChange(event)}
      />

      {successMessage && <div className="success-message">{successMessage}</div>}

      {songs.length === 0 ? (
        <div className="empty-state">
          <strong>No hay canciones todavía</strong>
          <span>Importa tus archivos de texto para comenzar.</span>
        </div>
      ) : (
        <div className="song-list" aria-label="Canciones importadas">
          {songs.map((song) => (
            <Link className="song-card" to={`/song/${encodeURIComponent(song.id)}`} key={song.id}>
              <strong>{song.title}</strong>
              {song.artist && <span>{song.artist}</span>}
            </Link>
          ))}
        </div>
      )}

      <PasteSongModal
        isOpen={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        onSuccess={handlePastedSong}
      />
    </section>
  );
}
