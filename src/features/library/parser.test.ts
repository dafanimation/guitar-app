// Descripción: "Pruebas unitarias para el parser de canciones en texto plano"
// Mejoras recientes: 1.2.0
// Ubicación: src/features/library/parser.test.ts
// ============================================================================
// Revisiones pendientes:

/** Unit tests for the plain-text guitar song parser. */
import { describe, expect, it } from 'vitest';
import { parseSongFile } from './parser';

const SONG_FILE = `Desperado - Canción del Mariachi
Los Lobos
Tono: G
[Tab - Intro]
E|--------7-7--7-7--8-7--7----8-7--7--------| 
B|------8-8-8--8-8--8-8--8-8--8-8--8-8--10--| 
[Primera Parte]
(Em)                                         B7
Soy un hombre muy honrado, que le gusta lo mejor(riff 1)`;

describe('parseSongFile', () => {
  it('parses the hybrid Desperado test fragment', () => {
    const song = parseSongFile(SONG_FILE, 'Desperado - Canción del Mariachi.txt');

    expect(song.title).toBe('Desperado - Canción del Mariachi');
    expect(song.artist).toBe('Los Lobos');
    expect(song.key).toBe('G');

    const intro = song.sections.find((section) => section.label === 'Tab - Intro');
    expect(intro).toBeDefined();
    expect(intro?.type).toBe('intro');
    expect(intro?.lines[0].tab).toEqual([
      'E|--------7-7--7-7--8-7--7----8-7--7--------|',
      'B|------8-8-8--8-8--8-8--8-8--8-8--8-8--10--|',
    ]);

    const firstPart = song.sections.find((section) => section.label === 'Primera Parte');
    expect(firstPart).toBeDefined();

    const line = firstPart?.lines[0];
    const b7 = line?.chords.find((chord) => chord.chord === 'B7');

    expect(b7).toBeDefined();
    expect(b7?.index).toBe(45);
    expect(line?.text).toBe('Soy un hombre muy honrado, que le gusta lo mejor');
    expect(line?.annotation).toBe('riff 1');
  });
});
