# GuitarAPP · Backlog y plan de trabajo

> Estado: 2026-12-15 · Ensayo + Afinador + Transport + Settings OK  
> Última sesión cerrada: afinador autónomo, visibilidad de ventanas en Settings, z-order, persistencia de layout.

---

## ✅ Hecho en la última iteración (referencia)

- [x] **Afinador autónomo** (`TunerWindow` con `onStart`/`onStop`/`isCapturing`/`error`).
  - Luz verde "Escuchando" pulsante.
  - Pausa local del detector sin apagar el micrófono.
- [x] **Visibilidad de ventanas de Ensayo** desde `SettingsContext.practiceVisibility`.
  - `setPracticeWindow(id, visible)` + `setPracticeVisibility(map)`.
  - Sección "Ventanas de Ensayo" en `SettingsFloatingMenu` (10 checkboxes).
- [x] **Z-order persistente** en `PracticePage` (`ZORDER_KEY`).
  - `bringToFront(id)` en `onMouseDown`.
- [x] **Botón ⚙️ en cabecera del overlay** → `window.dispatchEvent(new CustomEvent('open-settings'))` → abre Settings.
- [x] **Z-index Settings** por encima del overlay (`settings-overlay: z-index 900`).
- [x] **Fixes de lint** (2 errores triviales): `db` sin usar en PracticePage, `PracticeVisibility` sin usar en Settings.
- [x] **Ensayo v5**: `PracticeWindow` extraído, layout por defecto 3 columnas, `transportH=96`.

---

## 🔴 Bloqueante conocido (no crítico, se puede dejar)

- **Solapamiento de ventanas** en 1920×1080 con layout por defecto.
  - Causa: `defaultLayout()` asume `bodyH = vh - 48` y reparte en 3 columnas; con alturas mínimas, Audio(40%)+Metrónomo(30%)+Detector(30%) excede `col2Avail` cuando hay `GAP × 2`.
  - Mitigación inmediata: pulsar `↺` en la cabecera del overlay tras primer arranque, o arrastrar. El z-order resuelve el uso.
  - Fix real: ver tarea **A1** abajo.

---

## 🎯 Plan de trabajo para la próxima sesión

### 🕐 Bloque 1 — Afinador: selector de afinación (30–45 min)

**Objetivo:** poder elegir EADGBE / Drop D / Half-step / Open G.

**Archivos a tocar:**
- `src/features/tuner/hooks/useTunerTuning.ts` (nuevo, ligero)
- `src/features/tuner/components/TunerDisplay.tsx` (cuerdas desde el tuning activo)
- `src/features/tuner/components/TunerWindow.tsx` (selector + botones de referencia)
- `src/features/settings/SettingsContext.tsx` (persistir `tunerTuning`)
- `src/features/settings/components/SettingsFloatingMenu.tsx` (select de afinación en "Ventanas de Ensayo")

**Criterios de aceptación:**
- [ ] Selector visible en la ventana Afinador.
- [ ] Cambiar afinación actualiza:
  - [ ] Cuerdas resaltadas en `TunerDisplay`.
  - [ ] Botones de tono de referencia.
- [ ] Persistencia en `localStorage` (clave `guitarapp-settings`).
- [ ] `npm run build` + `npm run lint` en verde.

**Nota técnica:** la detección de pitch **no** cambia con la afinación (solo qué nota se espera por cuerda). El filtro opcional por cuerda fija es tarea **B3**.

---

### 🕑 Bloque 2 — Modo "Solo canción" en Ensayo (20 min)

**Objetivo:** ocultar todas las ventanas menos Transport + Song para tocar sin distracciones.

**Archivos:**
- `src/features/practice/pages/PracticePage.tsx` (estado `soloSongMode`, toggle en cabecera)
- `src/features/settings/SettingsContext.tsx` (opcional persistir `practiceSoloMode`)

**Criterios de aceptación:**
- [ ] Botón "🎯 Solo canción" en la cabecera del overlay.
- [ ] Al activar: solo se renderizan `Transport` y `Song` (respeta `practiceVisibility`).
- [ ] Al desactivar: vuelve el layout con las ventanas activas en `practiceVisibility`.
- [ ] Sin cambios en el layout persistido (es solo un filtro visual).

**Nota:** `Transport` debe seguir visible para poder Pause/Restart.

---

### 🕒 Bloque 3 — Persistencia "última canción abierta" en `/practice` (15 min)

**Objetivo:** al recargar `/practice` reabrir el overlay con la última canción y su layout.

**Archivos:**
- `src/features/practice/pages/PracticePage.tsx` (`LAST_OPENED_KEY = 'guitarapp-practice-last-opened-v1'`)

**Criterios de aceptación:**
- [ ] Al abrir una canción (`openSong`) → guardar `{ songId, setlistId }` en localStorage.
- [ ] Al montar `PracticePage` → si hay `last-opened` válido y existe la canción, reabrir overlay con `setFullscreen(true)`.
- [ ] Si la canción ya no existe → limpiar clave y quedarse en selector.
- [ ] Al pulsar `⇄` (cambiar canción) → limpiar clave (o sobrescribir al elegir otra).
- [ ] Al pulsar `✕` (salir) → limpiar clave.

**Nota:** el layout (`LAYOUT_KEY`) y z-order (`ZORDER_KEY`) ya se persisten; no hace falta tocarlos.

---

## 🗂 Backlog completo (para iteraciones posteriores)

### Corto plazo (esta semana)

- [ ] **A1 · Layout por defecto sin solapamientos en 1920×1080.**
  - Recalcular `defaultLayout()` para que `col2Avail` y `col3Avail` respeten `GAP × 2` y `PAD × 2`.
  - `songW` configurable desde Settings (`practiceSongWidthPct` 20–50%, `practiceSongHeightPct` 40–80%).
  - `acordes` y `tabs` se reparten el hueco restante de columna 1.
  - Acepta: `↺` en cabecera debe dejar 0 solapamientos en 1920×1080.

- [ ] **A2 · Modo "Solo canción"** (ver Bloque 2 arriba).

- [ ] **A3 · Afinador: selector de afinación** (ver Bloque 1 arriba).

- [ ] **A4 · Afinador: modo "por cuerda".**
  - `TunerWindow` con `lockedString: 'E2' | 'A2' | ... | null`.
  - Si `lockedString` no es null: mostrar aguja solo cuando `detection.noteIndex === midi(lockedString)`.
  - Añadir chip en `TunerDisplay` con la cuerda fijada.

- [ ] **A5 · Persistencia "última canción abierta"** (ver Bloque 3 arriba).

- [ ] **A6 · Fix duplicidad botón "Activar micrófono"** en `/tuner`.
  - En `TunerPage` actualmente queda un botón externo + el de `TunerWindow`. Unificar en `TunerWindow` (ya lo hace); eliminar el botón de `TunerPage`.

### Medio plazo

- [ ] **B1 · Setlists en Supabase.**
  - Tabla `setlists` (id uuid, user_id uuid, name text, created_at, updated_at).
  - Tabla `setlist_songs` (setlist_id uuid, song_id uuid, position int).
  - RLS por `user_id`.
  - Migrar `usePracticeSetlists` a Supabase con fallback local si offline.
  - Sync LWW con `updated_at`.

- [ ] **B2 · Auto-guardado de BPM del metrónomo en la canción.**
  - Al cambiar BPM en Ensayo → `db.songs.put({ ...song, bpm, syncState: 'dirty', updatedAt: Date.now() })`.
  - Debe respetar transposición y capo (no los cambia).

- [ ] **B3 · Micrófono compartido entre pestañas.**
  - Detectar `NotAllowedError` / `NotReadableError` en `useMicrophone` → mostrar aviso "Micrófono en uso en otra pestaña. Cierra `/tuner` o `/practice` duplicados."

- [ ] **B4 · Loop A-B sobre líneas activas.**
  - En `PracticePage`: estado `loopStartLine`, `loopEndLine` (índices de línea global).
  - Botón "🔁 A-B" en ventana Transport.
  - Auto-scroll reinicia al llegar a `loopEndLine`.
  - Persistencia opcional en `song` (`loopStart`, `loopEnd`).

- [ ] **B5 · Afinador: auto-apagado tras 30 s sin señal.**
  - Pausar `usePitchDetector` localmente.
  - Mostrar "Micrófono inactivo · Toca para reanudar" en `TunerWindow`.

### Largo plazo

- [ ] **C1 · Multinstrumento en Ensayo.**
  - `useChordDetector` ya acepta `instrument`: `'guitar' | 'ukulele' | 'piano' | 'flute'`.
  - Selector en `SettingsFloatingMenu`.
  - `ChordBank` → diccionario por instrumento (`chordDictionary.ts` ya ampliado; extender).
  - `TunerDisplay` → cuerdas por instrumento (ukelele GCEA, piano teclas, flauta llaves).

- [ ] **C2 · Grabación multipista.**
  - `OfflineAudioContext` o WebAudio mixing: mic + backing (audio del usuario si existe).

- [ ] **C3 · Análisis post-grabación.**
  - Comparar acordes detectados vs. esperados → puntuación / timeline.

- [ ] **C4 · Exportar setlist.**
  - `.txt` simple (fácil).
  - PDF con cabecera (necesita librería).

- [ ] **C5 · PWA offline real.**
  - Service Worker (`vite-plugin-pwa`) con precacheo de assets.
  - Cache-first para la biblioteca descargada (Dexie ya lo cubre).
  - Instalación en escritorio y móvil.

---

## 🔧 Comandos de verificación

```bash
npm run build   # debe compilar sin errores
npm run lint    # 0 errores / 0 warnings
npm run test    # tests del parser en verde
npm run dev -- --host  # probar en móvil por red local (sin HTTPS)