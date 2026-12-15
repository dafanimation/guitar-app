// description: Componente que representa un banco de acordes con diagramas de acordes. El componente muestra una lista de acordes y permite seleccionar un acorde activo. También permite minimizar el banco de acordes y arrastrarlo si se habilita la opción correspondiente.
// props: chords (string[]) - Lista de nombres de acordes; selectedChord (string | null) - Acorde actualmente seleccionado; activeChord (string | null) - Acorde activo; minimized (boolean, opcional) - Indica si el banco de acordes está minimizado; onMinimize (function, opcional) - Función que se llama al minimizar o restaurar el banco de acordes; title (string, opcional) - Título del banco de acordes; dragHandle (boolean, opcional) - Indica si se habilita la opción de arrastrar el banco de acordes; mobile (boolean, opcional) - Indica si se está en un dispositivo móvil.
// ubicación: src/features/player/components/ChordBank.tsx
// version: 1.0.0
// Mejoras: Añadir soporte para arrastrar el banco de acordes, mejorar la accesibilidad y la experiencia del usuario en dispositivos móviles, permitir personalizar el título del banco de acordes y agregar estilos adicionales para mejorar la apariencia visual.
// Mejoras futuras: Implementar la funcionalidad de arrastrar y soltar para reorganizar los acordes, agregar soporte para diferentes afinaciones y tipos de instrumentos, permitir la búsqueda y filtrado de acordes, y mejorar la integración con otras partes de la aplicación, como el reproductor de audio y el metrónomo.
// Amliar banco de acordes: Permitir al usuario agregar, eliminar y editar acordes en el banco de acordes, así como guardar y cargar configuraciones personalizadas de acordes. Esto podría incluir la capacidad de importar y exportar listas de acordes, así como la integración con bibliotecas de acordes en línea para acceder a una amplia variedad de acordes y diagramas.
// Mejoras de accesibilidad: Implementar soporte para lectores de pantalla y navegación por teclado, así como mejorar la compatibilidad con dispositivos móviles y pantallas táctiles. Esto podría incluir la adición de descripciones de accesibilidad para los diagramas de acordes y la implementación de controles de navegación más intuitivos para usuarios con discapacidades visuales o motoras.
// Mejoras de rendimiento: Optimizar el rendimiento del componente para manejar grandes cantidades de acordes y diagramas sin afectar la experiencia del usuario. Esto podría incluir la implementación de técnicas de renderizado virtualizado y la optimización de la carga de recursos gráficos para mejorar la velocidad y la eficiencia del componente.
// Mejoras de personalización: Permitir a los usuarios personalizar la apariencia del banco de acordes, incluyendo opciones para cambiar colores, fuentes y estilos de los diagramas de acordes. Esto podría incluir la capacidad de guardar y cargar configuraciones de apariencia personalizadas para adaptarse a las preferencias individuales de los usuarios.
// Mejoras de integración: Integrar el banco de acordes con otras partes de la aplicación, como el reproductor de audio y el metrónomo, para proporcionar una experiencia de usuario más completa y coherente. Esto podría incluir la capacidad de sincronizar los acordes con la reproducción de audio y ajustar automáticamente el tempo del metrónomo según los acordes seleccionados.
// Ampliar base de datos de acordes: Ampliar la base de datos de acordes para incluir una mayor variedad de acordes y diagramas, incluyendo acordes avanzados y variaciones. Esto podría incluir la integración con bibliotecas de acordes en línea y la capacidad de importar y exportar listas de acordes personalizadas para adaptarse a las necesidades individuales de los usuarios.

import { ChordDiagram } from '@/features/chords/components/ChordDiagram';

interface ChordBankProps {
  chords: string[];
  selectedChord: string | null;
  activeChord: string | null;
  minimized?: boolean;
  onMinimize?: () => void;
  title?: string;
  dragHandle?: boolean;
  mobile?: boolean;
}

export function ChordBank({
  chords,
  selectedChord,
  activeChord,
  minimized = false,
  onMinimize,
  title = 'Banco de acordes',
  dragHandle = false,
  mobile = false,
}: ChordBankProps) {
  return (
    <aside className={`chord-bank chord-bank-floating w-full h-full flex flex-col${mobile ? ' chord-bank-mobile' : ''}`} aria-label="Banco de acordes">
      <header className={dragHandle ? 'window-drag-handle sticky top-0 z-10 bg-[var(--surface-color)] w-full cursor-move select-none border-b rounded-t-xl flex items-center justify-between px-3 py-1.5' : 'floating-window-header w-full'}>
        <strong className="flex items-center gap-2">{dragHandle && <span className="move-icon" aria-hidden="true">⠿</span>}{title}</strong>
        {onMinimize && (
          <button type="button" className="no-drag" onMouseDown={(event) => event.stopPropagation()} onClick={onMinimize} aria-label={minimized ? 'Restaurar banco de acordes' : 'Minimizar banco de acordes'}>
            {minimized ? '▢' : '—'}
          </button>
        )}
      </header>
      {!minimized && (
        <div
          className="chord-bank-content"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))',
            gap: '10px',
            alignContent: 'start',
            padding: '12px',
            overflowY: 'auto',
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
          }}
        >
          {chords.map((chord) => (
            <ChordDiagram
              key={chord}
              name={chord}
              highlighted={selectedChord === chord || activeChord === chord}
            />
          ))}
        </div>
      )}
      {mobile && minimized && null}
    </aside>
  );
}
