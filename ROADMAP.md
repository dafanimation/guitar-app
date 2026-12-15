# ROADMAP — Plan de Trabajo de GuitarAPP

## Estado del proyecto

| Fase | Estado | Entregable principal |
|---|---|---|
| 0 | Completada | Base del proyecto React + TypeScript + Vite |
| 1 | Completada | Tipos de canciones, secciones, líneas y acordes |
| 2 | Completada | Persistencia local con Dexie/IndexedDB |
| 3 | Completada | Biblioteca, importación y edición de canciones |
| 4 | Completada | Parser híbrido de acordes, letras y tablaturas |
| 5 | Completada | Banco de acordes y diagramas responsive |
| 6 | Completada | Afinador, metrónomo, micrófono y grabación |
| 7 | Completada | Modo Play, sincronización de acordes y karaoke por voz |
| 8 | Completada | Auto-scroll contenido dentro del panel de letra y respaldo manual |
| 9 | Completada | Autenticación con Supabase: registro, inicio/cierre de sesión y recuperación |
| 10 | Completada | Sincronización bidireccional Local <-> Supabase con Last-Write-Wins |

## Testing

Ejecuta las pruebas unitarias con:

```bash
npm run test
```

Las pruebas actuales se concentran en `src/features/library/parser.test.ts` y verifican el parser de canciones: detección de títulos, artista y tono; extracción de secciones; reconocimiento de tablaturas; parsing de acordes en columnas; y conservación del texto de la letra.

Antes de cerrar una fase o publicar una versión, también conviene validar:

```bash
npm run lint
npm run build
```

## Próximos pasos — Backlog priorizado

1. **Sincronización en la nube con Supabase** — Implementar CRUD remoto asociado al usuario autenticado y estrategia `last-write-wins` para sincronizar biblioteca, canciones y metadatos entre dispositivos.
2. **Mejoras del motor de audio** — Ejecutar el análisis FFT en un Web Worker para evitar bloqueos de la interfaz y mejorar la estabilidad en dispositivos móviles.
3. **Exportación de canciones a PDF** — Generar PDF imprimible con letra, acordes, tablaturas y formato configurable.
4. **PWA completa** — Añadir Service Worker, manifiesto e instalación offline real para que el repertorio y la aplicación estén disponibles sin conexión.
