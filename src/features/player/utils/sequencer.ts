/** Descripcion: Utilidades para secuenciar acordes de una canción para su reproducción. */
/** Dependencias: TypeScript, Song type from '@/types/song' */
/** Ubicación: src/features/player/utils/sequencer.ts */
/** Versión: 1.0.0 */
/** Mejoras: Se ha agregado la función `flattenChords` para aplanar las posiciones de los acordes de una canción en un orden de 
 * reproducción lineal, lo que facilita la sincronización y visualización de los acordes durante la reproducción. Además, se ha 
 * definido la interfaz `SequencedChord` para representar cada acorde con su índice de línea, índice de sección y posición global, 
 * mejorando la claridad y estructura del código. */
/** Mejorar: Se podría implementar una función adicional para ordenar los acordes por su posición en el tiempo de reproducción, 
 * permitiendo una visualización más precisa y sincronizada de los acordes durante la interpretación de la canción. Además, se 
 * podrían agregar opciones para filtrar o agrupar los acordes por sección o línea, mejorando la experiencia del usuario al 
 * interactuar con la secuencia de acordes. */
/** Ideas de mejora: Se podría agregar soporte para acordes con variaciones y extensiones, permitiendo una representación más 
 * completa y precisa de los acordes utilizados en la canción. Además, se podrían implementar funciones para analizar la 
 * progresión de acordes y proporcionar sugerencias de acordes alternativos o complementarios, mejorando la experiencia del 
 * usuario al tocar o practicar la canción. */
/** Experiencia de usuario: Se podría mejorar la experiencia del usuario proporcionando una interfaz visual que muestre la 
 * secuencia de acordes en tiempo real durante la reproducción de la canción, con resaltado de acordes activos y transiciones 
 * suaves entre acordes. Esto podría incluir animaciones, efectos de resaltado y otras mejoras visuales para hacer que la 
 * experiencia de interpretación sea más atractiva y divertida para los usuarios. */
/** Accesibilidad: Se podrían implementar mejoras en la accesibilidad de la secuencia de acordes, incluyendo soporte para 
 * lectores de pantalla y navegación por teclado. Esto podría incluir la adición de descripciones de accesibilidad para los 
 * acordes y la implementación de controles de navegación más intuitivos para usuarios con discapacidades visuales o motoras. 
 * Además, se podrían agregar opciones para personalizar la apariencia de la secuencia de acordes, mejorando la legibilidad y 
 * la comodidad durante la interpretación de la canción. */

/** Flattens a song's chord positions into playback order. */
import type { Song } from '@/types/song';

export interface SequencedChord {
  chord: string;
  lineIndex: number;
  sectionIndex: number;
  globalIndex: number;
}

export function flattenChords(song: Song): SequencedChord[] {
  const chords: SequencedChord[] = [];

  song.sections.forEach((section, sectionIndex) => {
    section.lines.forEach((line, lineIndex) => {
      line.chords.forEach((position) => {
        chords.push({
          chord: position.chord,
          lineIndex,
          sectionIndex,
          globalIndex: chords.length,
        });
      });
    });
  });

  return chords;
}
