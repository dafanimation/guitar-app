// Descripción: "Parser de canciones en texto plano para GuitarAPP"
// Mejoras recientes: 1.2.0
// Ubicación: src/features/library/parser.ts
// ============================================================================
// IMPORTANTE: NO modificar analyser.fftSize aquí. El detector de acordes
// Mejoras pendientes:

// ============================================================================
/** Hand-written parser for importing GuitarAPP plain-text song files. */
import type {
  ChordPosition,
  Section,
  SectionType,
  Song,
} from '@/types/song';

const TAB_STRING_NAMES = new Set(['E', 'B', 'G', 'D', 'A']);
const CHORD_PATTERN = /[A-G](?:#|b)?(?:(?:maj|min|m|dim|aug|sus|add|M)[0-9]*)?(?:[0-9]+)?(?:\/[A-G](?:#|b)?)?/g;

function cleanText(content: string): string {
  return content
    .replace(/^\uFEFF/, '')
    .replace(/\u200B/g, '')
    .replace(/\r\n?/g, '\n');
}

function getSectionType(label: string): SectionType {
  const normalized = label.toLowerCase();
  if (normalized.includes('intro')) return 'intro';
  if (normalized.includes('estribillo') || normalized.includes('chorus')) return 'chorus';
  if (normalized.includes('solo')) return 'solo';
  if (normalized.includes('interlude') || normalized.includes('puente')) return 'interlude';
  if (normalized.includes('tab')) return 'tab';
  if (normalized.includes('parte') || normalized.includes('verse') || normalized.includes('verso')) {
    return 'verse';
  }
  return 'custom';
}

function isTabLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const firstPipeIndex = trimmed.indexOf('|');
  if (firstPipeIndex < 0) return false;
  const marker = trimmed.slice(0, firstPipeIndex).trim();
  return TAB_STRING_NAMES.has(marker) || /^e?\|/i.test(trimmed);
}

function extractAnnotations(text: string): { text: string; annotation: string } {
  const annotations: string[] = [];
  const withoutAnnotations = text.replace(/\(([^()]*)\)/g, (_match, annotation: string) => {
    const normalized = annotation.trim();
    if (normalized) annotations.push(normalized);
    return '';
  });

  return {
    text: withoutAnnotations.replace(/[ \t]+$/g, '').trimEnd(),
    annotation: annotations.join(', '),
  };
}

function extractChordPositions(chordLine: string): ChordPosition[] {
  const positions: ChordPosition[] = [];
  const matches = chordLine.matchAll(CHORD_PATTERN);

  for (const match of matches) {
    if (match.index === undefined) continue;
    const chord = match[0];
    if (!/^[A-G]/.test(chord)) continue;

    positions.push({ chord, index: match.index });
  }

  return positions;
}

function isChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || isTabLine(trimmed)) return false;

  const matches = Array.from(trimmed.matchAll(CHORD_PATTERN));
  if (matches.length === 0) return false;

  let residue = trimmed;
  for (const match of matches) {
    residue = residue.replace(match[0], '');
  }
  residue = residue.replace(/[\s()\-/]/g, '');
  return residue.length === 0;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  throw new Error('El navegador no soporta generación segura de UUID.');
}

export function parseSongFile(fileContent: string, fileName: string): Song {
  const lines = cleanText(fileContent).split('\n');
  let title = '';
  let artist = '';
  let key = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const titleMatch = line.match(/^\s*(?:Título|Title)\s*:\s*(.+)$/i);
    const artistMatch = line.match(/^\s*(?:Artista|Artist)\s*:\s*(.+)$/i);
    const keyMatch = line.match(/^\s*(?:Tono|Key)\s*:\s*(.+)$/i);

    if (titleMatch) title = titleMatch[1].trim();
    else if (artistMatch) artist = artistMatch[1].trim();
    else if (keyMatch) key = keyMatch[1].trim();
  }

  if (!title) {
    const firstHeader = lines.find((line) => line.trim() && !/^\[.*\]$/.test(line.trim()));
    title = firstHeader?.replace(/\.txt$/i, '').trim() || fileName.replace(/\.txt$/i, '').trim();
  }

  if (!artist) {
    const artistCandidate = lines
      .map((line) => line.trim())
      .find((line, index) => {
        if (!line || /^\[.*\]$/.test(line) || /^\s*(?:Tono|Key)\s*:/.test(line)) return false;
        return index > 0 && line !== title;
      });
    artist = artistCandidate || '';
  }

  const sections: Section[] = [];
  let currentSection: Section | null = null;
  let pendingChords: ChordPosition[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (currentSection) pendingChords = [];
      continue;
    }

    const sectionMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      const label = sectionMatch[1].trim();
      currentSection = {
        type: getSectionType(label),
        label,
        lines: [],
        variants: [],
      };
      sections.push(currentSection);
      pendingChords = [];
      continue;
    }

    if (/^\s*(?:Título|Title|Artista|Artist|Tono|Key)\s*:/i.test(trimmed)) continue;

    if (!currentSection) {
      currentSection = { type: 'custom', label: 'General', lines: [], variants: [] };
      sections.push(currentSection);
    }

    if (isTabLine(trimmed)) {
      pendingChords = [];
      const previousLine = currentSection.lines[currentSection.lines.length - 1];
      if (previousLine?.tab.length) {
        previousLine.tab.push(rawLine.trimEnd());
      } else {
        currentSection.lines.push({ text: '', chords: [], tab: [rawLine.trimEnd()], annotation: '' });
      }
      continue;
    }

    if (isChordLine(trimmed)) {
      pendingChords = extractChordPositions(rawLine);
      continue;
    }

    const extracted = extractAnnotations(rawLine.trim());
    currentSection.lines.push({
      text: extracted.text,
      chords: pendingChords,
      tab: [],
      annotation: extracted.annotation,
    });
    pendingChords = [];
  }

  if (sections.length === 0) {
    sections.push({ type: 'custom', label: 'General', lines: [], variants: [] });
  }

  return {
    id: makeId(),
    title,
    artist,
    key,
    transposeOffset: 0,
    capo: 0,
    chordVariants: [],
    folderId: null,
    tags: [],
    sections,
    updatedAt: Date.now(),
    deviceId: 'local-device',
    syncState: 'dirty',
  };
}

export function songToString(song: Song): string {
  const output: string[] = [];

  if (song.title) output.push(`Título: ${song.title}`);
  if (song.artist) output.push(`Artista: ${song.artist}`);
  if (song.key) output.push(`Tono: ${song.key}`);

  for (const section of song.sections) {
    if (output.length > 0) output.push('');
    output.push(`[${section.label}]`);

    for (const line of section.lines) {
      if (line.tab.length > 0) {
        output.push(...line.tab);
        continue;
      }

      if (line.chords.length > 0) {
        const chordLine = Array.from({ length: Math.max(line.text.length, ...line.chords.map((chord) => chord.index + chord.chord.length)) }, () => ' ').join('');
        const chordChars = chordLine.split('');
        for (const chord of line.chords) {
          const index = Math.max(0, chord.index);
          for (let offset = 0; offset < chord.chord.length; offset += 1) {
            chordChars[index + offset] = chord.chord[offset];
          }
        }
        output.push(chordChars.join('').trimEnd());
      }

      let textLine = line.text;
      if (line.annotation) textLine += `(${line.annotation})`;
      if (textLine) output.push(textLine);
    }
  }

  return output.join('\n').trim();
}
