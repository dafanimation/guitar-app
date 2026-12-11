Actúa como un ingeniero de software senior especializado en React, TypeScript, Vite y Supabase.

CONTEXTO DEL PROYECTO
App web progresiva (PWA) para guitarristas. Biblioteca personal de canciones con letra, acordes y tablatura en texto plano organizada por carpetas. Incluye visor con scroll sincronizado, editor con transposición y variaciones de acordes, afinador independiente por micrófono, modo ensayo (metrónomo + loop + velocidad + grabación), y sincronización entre dispositivos vía Supabase (un usuario, varios dispositivos, conflictos last-write-wins).

STACK OBLIGATORIO
- Vite + React 18+ + TypeScript (strict)
- IndexedDB con Dexie.js (fuente de verdad local, offline-first)
- Supabase (Auth + Postgres + Realtime) como backend de sincronización
- Vitest para tests unitarios (especialmente del parser de importación)
- ESLint + Prettier
- Estructura feature-based (features/library, features/player, features/tuner, features/compose-v2, features/sync)

TAREA
Genera TODOS los archivos necesarios para tener un esqueleto funcional que arranque con `npm run dev` y muestre una pantalla de inicio con navegación básica (Biblioteca, Afinador, Ensayo). Incluye:

1. package.json con scripts: dev, build, preview, test, lint, format.
2. vite.config.ts con alias @/ → src/.
3. tsconfig.json y tsconfig.node.json con strict: true y paths para el alias.
4. index.html en la raíz con <div id="root"> y el script module apuntando a /src/main.tsx.
5. src/main.tsx que monta <App /> con StrictMode.
6. src/app/App.tsx con un router mínimo (React Router v6) y un layout con barra de navegación (Biblioteca / Afinador / Ensayo).
7. src/app/providers.tsx que envuelva la app con el contexto de Supabase y el contexto de base de datos local (Dexie).
8. src/lib/supabaseClient.ts que lea VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY desde import.meta.env y exporte el cliente createClient.
9. src/lib/db.ts con la definición de Dexie: tablas songs, folders, settings. Cada song tendrá los campos: id, title, artist, key, transposeOffset, capo, sections (JSON), updatedAt, deviceId, syncState.
10. src/features/library/pages/LibraryPage.tsx con un listado vacío y un botón "Importar .txt" que abra un <input type="file" multiple accept=".txt"> (sin lógica de parser todavía, solo el placeholder).
11. src/features/tuner/pages/TunerPage.tsx con un placeholder que muestre "Afinador — próximamente" y un botón para solicitar permiso de micrófono (getUserMedia) que solo loguee el stream en consola.
12. src/features/practice/pages/PracticePage.tsx con un placeholder de "Modo Ensayo" y controles estáticos (BPM, play/pause).
13. .env.local con las variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY vacías (el usuario las rellenará).
14. .env.example con las mismas variables y comentarios de dónde obtenerlas.
15. .gitignore que incluya node_modules, dist, .env.local, .env.*.local, coverage.
16. .eslintrc.cjs y .prettierrc configurados para React + TypeScript.
17. README.md con las instrucciones de arranque (ver más abajo).

RESTRICCIONES
- No implementes todavía el parser de .txt ni la lógica de sincronización; solo el esqueleto.
- No añadas dependencias que no estén en la lista de stack obligatorio.
- Todos los archivos deben ser válidos y compilar sin errores de TypeScript.
- Usa imports relativos con el alias @/ cuando corresponda.
- Comenta brevemente cada archivo con un bloque /** ... */ al inicio explicando su propósito.

ENTREGABLE
Devuelve el contenido completo de cada archivo en bloques de código separados, indicando la ruta exacta (ej. src/main.tsx). Al final, añade una sección "Comandos de arranque" con los pasos para instalar dependencias, configurar Supabase y ejecutar el proyecto.