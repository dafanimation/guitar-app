# GuitarAPP · Backlog y plan de trabajo

> **Última actualización:** 2026-12-17  
> **Estado:** Ensayo v5.2 · Afinador v3.0 · Biblioteca v2.1 · Modelo folders/tags · Sync Supabase · Editor con etiquetas · Setlists rework · B2 auto-guardado BPM · Fix mic residual · Fix avance excesivo · Toggles de ventanas.

---

## 🔴 PRIORIDAD 1 (esta semana) — PWA instalable completa

**Objetivo:** convertir GuitarAPP en una PWA real, instalable en móvil y escritorio, con funcionamiento offline del shell y de la biblioteca local.

### Por qué ahora

La app ya está en un punto de madurez funcional: biblioteca + editor + visor + ensayo + afinador + setlists + sync. **Convertirla en PWA es lo que da el salto a "app nativa"** y desbloquea:
- Icono en pantalla de inicio del móvil (iOS y Android).
- Uso sin barra de navegador.
- Apertura offline (ya tenemos Dexie con todos los datos).
- Sincronización al recuperar conexión.
- HTTPS real necesario también para `getUserMedia` (micrófono) y `SpeechRecognition` (voz/karaoke) **en móvil**.

### Alcance técnico

| Pieza | Herramienta / archivo |
|---|---|
| Build PWA + Service Worker | `vite-plugin-pwa` (Workbox) |
| Manifest | Generado por el plugin (o `public/manifest.webmanifest` manual) |
| Iconos | `public/icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `apple-touch-icon.png` |
| Registro SW | Automático via `virtual:pwa-register` en `src/main.tsx` |
| Meta iOS | `index.html`: `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-touch-icon` |
| Prompt de instalación | Componente `InstallPrompt.tsx` (beforeinstallprompt en Chrome/Edge) |
| Offline first | Workbox `precacheAndRoute` para shell + `StaleWhileRevalidate` para Supabase REST |
| HTTPS para móvil | `npx cloudflared tunnel --url http://localhost:5173` en dev; deploy en Netlify/Vercel para producción |

### Plan de ejecución

#### Fase PWA-1 — Configuración base (30 min)

**Archivos a crear/modificar:**

1. `package.json` → instalar:
   ```bash
   npm install -D vite-plugin-pwa
   npm install workbox-window
vite.config.ts → añadir plugin:

ts
import { VitePWA } from 'vite-plugin-pwa';

VitePWA({
  registerType: 'prompt',              // preguntar antes de actualizar
  includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
  manifest: {
    name: 'GuitarAPP · Repertorio y práctica',
    short_name: 'GuitarAPP',
    description: 'Biblioteca de canciones con acordes, tablaturas, afinador y modo ensayo.',
    theme_color: '#171717',
    background_color: '#171717',
    display: 'standalone',
    orientation: 'any',
    start_url: '/',
    scope: '/',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Biblioteca', url: '/library', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Modo Ensayo', url: '/practice', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Afinador', url: '/tuner', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
    navigateFallback: '/index.html',
    runtimeCaching: [
      {
        // Supabase REST → network-first (offline: cae al cache)
        urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/.*/i,
        handler: 'NetworkFirst',
        options: {
          cacheName: 'supabase-rest',
          networkTimeoutSeconds: 3,
          expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        // Fuentes Google (si se usan) → cache-first
        urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'google-fonts',
          expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
        },
      },
    ],
  },
  devOptions: { enabled: true },   // probar SW en dev
})
index.html → añadir meta tags iOS y theme:

html
<meta name="theme-color" content="#171717">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="GuitarAPP">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
src/main.tsx → registro SW + update prompt:

tsx
import { registerSW } from 'virtual:pwa-register';

const updateSW = registerSW({
  onNeedRefresh() { window.dispatchEvent(new CustomEvent('pwa-need-refresh')); },
  onOfflineReady() { window.dispatchEvent(new CustomEvent('pwa-offline-ready')); },
});
// Exponer updateSW para el banner de "Nueva versión disponible → Actualizar"
(window as any).__pwaUpdate = updateSW;
Fase PWA-2 — Iconos (15 min)
Crear 4 PNG en public/icons/:

icon-192.png (192×192)

icon-512.png (512×512)

icon-512-maskable.png (512×512 con margen interno ~20% para safe area)

apple-touch-icon.png (180×180)

Fuente: logotipo simple (puede ser texto "G" + guitarra SVG, generado con Figma/Inkscape o un generador online).

Fase PWA-3 — Prompt de instalación + banner de update (30 min)
Nuevo src/features/pwa/components/InstallPrompt.tsx:

Escucha beforeinstallprompt → guarda el evento diferido.

Muestra un botón flotante discreto "📲 Instalar app".

Al pulsar → deferredPrompt.prompt().

Si display-mode: standalone (ya instalada) → no muestra nada.

iOS Safari: mostrar un tooltip "Compartir → Añadir a pantalla de inicio" (iOS no soporta beforeinstallprompt).

Nuevo src/features/pwa/components/PwaUpdateBanner.tsx:

Escucha pwa-need-refresh → muestra banner "Nueva versión disponible · Actualizar".

Al pulsar → (window as any).__pwaUpdate(true).

Escucha pwa-offline-ready → toast "Listo para usar sin conexión".

Fase PWA-4 — HTTPS en móvil para test (opcional pero recomendado)
Dos caminos:

A) Túnel: npx cloudflared tunnel --url http://localhost:5173 → URL HTTPS temporal. Probar PWA + micrófono + voz en el móvil sin deployar.

B) Deploy: Netlify / Vercel / Cloudflare Pages → HTTPS permanente. Requiere repo en GitHub (ya lo tienes).

Para producción real se recomienda B. A para desarrollo.

Criterios de aceptación PWA
□ npm run build genera dist/manifest.webmanifest + dist/sw.js sin warnings de PWA.
□ Chrome DevTools → Application → Manifest: sin errores, iconos cargados (192, 512, maskable).
□ Chrome DevTools → Application → Service Workers: activo, sin errores.
□ Lighthouse PWA: todos los checks en verde.
□ Instalable en escritorio (Chrome: icono "Instalar GuitarAPP" en barra de direcciones).
□ Instalable en Android Chrome (botón "Instalar" o banner nativo).
□ Instalable en iOS Safari: "Compartir → Añadir a pantalla de inicio" → aparece icono + nombre.
□ Abrir la app instalada → sin barra del navegador, display: standalone.
□ Modo avión ON → abrir app → biblioteca carga (Dexie), editor carga, visor carga, afinador arranca (micrófono no requiere internet).
□ Al volver online → sincronización manual desde el botón existente funciona.
□ pwa-need-refresh aparece al hacer cambios en el código y reconstruir → click en "Actualizar" recarga limpia.
□ pwa-offline-ready aparece al primer arranque después de instalar.
Bloqueantes / notas técnicas
getUserMedia en móvil requiere HTTPS. Con túnel (cloudflared) o deploy HTTPS funciona. En http://192.168.x.x:5173 (LAN sin HTTPS) Chrome Android bloquea el micrófono. → Avisar al usuario en la UI (!window.isSecureContext ya se comprueba en SongViewerPage).

SpeechRecognition en iOS Safari: no soportado en algunas versiones. Fallback: mensaje claro "Reconocimiento de voz no disponible en este navegador" (ya implementado en useVoiceSync).

Supabase Auth con redirect: si usas login con email/contraseña y confirmación, revisar que los redirects de la PWA apunten a /. El start_url: '/' lo cubre.

Tamaño del SW: el precache incluye los chunks grandes (Supabase 232 kB + React 164 kB). Si supera límites de Workbox, subir maximumFileSizeToCacheInBytes: 5 * 1024 * 1024 en workbox.

🟠 PRIORIDAD 2 (corto plazo) — UX pendiente
A2 · Modo "Solo canción" en Ensayo (~20 min)
Objetivo: ocultar todas las ventanas menos Transport + Song para tocar sin distracciones.

Archivos:

src/features/practice/pages/PracticePage.tsx (estado soloSongMode, toggle en cabecera)

src/features/settings/SettingsContext.tsx (opcional persistir practiceSoloMode)

Criterios:

□ Botón "🎯 Solo canción" en la cabecera del overlay.
□ Al activar: solo se renderizan Transport y Song.
□ Al desactivar: vuelve el layout con las ventanas activas en practiceVisibility.
□ Sin cambios en el layout persistido (filtro visual).
□ La barra de toggles de la cabecera se oculta o desactiva mientras soloSongMode=true.
A5 · Persistencia "última canción abierta" (~15 min)
Objetivo: al recargar /practice reabrir el overlay con la última canción.

Archivos:

src/features/practice/pages/PracticePage.tsx (LAST_OPENED_KEY = 'guitarapp-practice-last-opened-v1')

Criterios:

□ Al abrir una canción (openSong) → guardar { songId, setlistId } en localStorage.
□ Al montar PracticePage → si hay last-opened válido y la canción existe, reabrir overlay con setFullscreen(true).
□ Si la canción ya no existe → limpiar clave y quedarse en selector.
□ Al pulsar ⇄ o ✕ → limpiar clave.
□ El layout (LAYOUT_KEY) y z-order (ZORDER_KEY) siguen persistiendo.
A4 · Afinador: modo "por cuerda" (~20 min)
Objetivo: fijar una cuerda y mostrar aguja solo cuando se detecta esa cuerda.

Archivos:

src/features/tuner/components/TunerWindow.tsx (lockedString: string | null)

src/features/tuner/components/TunerDisplay.tsx (chip de cuerda fijada)

src/features/settings/SettingsContext.tsx (persistir tunerLockedString)

Criterios:

□ Chip seleccionable en TunerWindow para fijar/quitar cuerda.
□ Si hay cuerda fijada y detection.noteIndex !== midi(lockedString) → aguja quieta + texto "Esperando E2…".
□ Si coincide → aguja activa normal.
□ Persistencia en localStorage.
🟡 PRIORIDAD 3 (medio plazo) — Funcionalidad avanzada
B1 · Setlists en Supabase (~60 min)
Objetivo: migrar setlists de localStorage a tablas remotas.

Migración SQL (supabase/migrations/003_setlists.sql):

sql
CREATE TABLE IF NOT EXISTS public.setlists (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  name text NOT NULL,
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at bigint NOT NULL,
  device_id text,
  sync_state text DEFAULT 'synced'
);

CREATE TABLE IF NOT EXISTS public.setlist_songs (
  setlist_id uuid REFERENCES public.setlists(id) ON DELETE CASCADE,
  song_id uuid NOT NULL,
  position integer NOT NULL,
  PRIMARY KEY (setlist_id, song_id)
);

ALTER TABLE public.setlists ENABLE ROW LEVEL SECURITY;
CREATE POLICY setlists_select ON public.setlists FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY setlists_insert ON public.setlists FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY setlists_update ON public.setlists FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY setlists_delete ON public.setlists FOR DELETE USING (auth.uid() = user_id);

ALTER TABLE public.setlist_songs ENABLE ROW LEVEL SECURITY;
CREATE POLICY setlist_songs_all ON public.setlist_songs FOR ALL USING (
  EXISTS (SELECT 1 FROM public.setlists s WHERE s.id = setlist_id AND s.user_id = auth.uid())
);
Archivos:

src/lib/db.ts (nuevas tablas setlists, setlist_songs en Dexie v4)

src/types/song.ts (tipo Setlist, SetlistSong)

src/features/practice/hooks/usePracticeSetlists.ts (migrar a Dexie + Supabase)

src/features/sync/syncService.ts (sync de setlists LWW)

Criterios:

□ Setlists creadas en un dispositivo aparecen en el otro tras sincronizar.
□ Offline: los cambios se guardan localmente y se suben al volver online.
□ Edición/borrado se propaga por LWW.
B4 · Loop A-B sobre líneas activas (~45 min)
Objetivo: bucle sobre un rango de líneas para practicar un riff/puente.

Archivos:

src/features/practice/pages/PracticePage.tsx (estado loopStart, loopEnd)

src/features/practice/components/TransportWindow.tsx (si se extrae) o inline en PracticePage

Criterios:

□ Botón "🔁 A-B" en ventana Transport.
□ Dos botones "Marcar A" / "Marcar B" que fijan activeLineIndex como inicio/fin.
□ Con loop activo y transport en playing: auto-scroll reinicia desde A al llegar a B.
□ Indicador visual en la ventana Canción del rango A-B.
□ Opcional: persistencia en song (loopStart, loopEnd).
🟢 PRIORIDAD 4 (largo plazo) — Expansión
C1 · Multinstrumento en Ensayo (~90 min)
useChordDetector ya acepta instrument: 'guitar' | 'ukulele' | 'piano' | 'flute'.

Selector en SettingsFloatingMenu.

ChordBank → diccionario por instrumento (chordDictionary.ts extender).

TunerDisplay → cuerdas por instrumento (ukelele GCEA, piano teclas, flauta llaves).

usePitchDetector ya funciona por frecuencia → el rango MIN_FREQ–MAX_FREQ se ajusta por instrumento.

C2 · Grabación multipista
OfflineAudioContext o WebAudio mixing: mic + backing (audio del usuario si existe).

Pista de audio asociada a cada canción.

C3 · Análisis post-grabación
Comparar acordes detectados vs. esperados → puntuación / timeline.

C4 · Exportar setlist
.txt simple (fácil).

PDF con cabecera (necesita librería, ej. jsPDF).

✅ Hecho (referencia histórica)
Iteración 2026-12-17 (madrugada)
☑ Bug ChordLine matched: solo la línea activa ilumina el acorde en verde.
☑ TunerWindow v3: inactivo por defecto, auto-pausa 30 s, luz verde/roja, prompt "Toca para reanudar".
☑ useMicrophone: detecta NotReadableError / TrackStartError → mensaje "Micrófono en uso en otra pestaña".
☑ TunerPage: confirmado sin botón duplicado (A6 cerrado).
☑ useSongSync v1.3: matching estricto, cooldown 900 ms, ventana 200 ms.
☑ PracticePage v5.2: closeOverlay detiene mic+grabadora; ESC llama a closeOverlay; sync solo en transport === 'playing'.
☑ Barra de toggles de ventanas en cabecera del overlay (10 botones, icono activo/inactivo).
Iteración 2026-12-16 (sesión larga)
☑ F1: modelo folders + tags en Dexie/Supabase; syncService v1.1 con sync de folders.
☑ F2: editor con selector de carpeta + chips de etiquetas.
☑ F3: SongPicker + LibraryPage con pestañas tipo navegador + sidebar carpetas/etiquetas + gestión + setlists rework + preview search.
☑ F4: registry de etiquetas en Dexie/Supabase (002_tags.sql) + useTags + gestión sidebar + autocomplete dropdown.
☑ B2: auto-guardado BPM desde Ensayo (debounce 400 ms, flush en closeOverlay/openSong/navigateSong/unmount).
☑ Fix: pestañas y SongPicker compilan; filteredSongsForPreview en PracticePage.
☑ A1: layout por defecto proporcional (42/29/29) sin solapamientos en 1920×1080.
☑ A3: selector de afinación (EADGBE / Drop D / Half-step / Open G) en TunerWindow + Settings.
☑ useFolders + useTags completos con CRUD.
☑ mejorasPENDIENTES.md reestructurado.
Iteración 2026-12-15
☑ Afinador autónomo (TunerWindow con onStart/onStop).
☑ Visibilidad de ventanas de Ensayo desde SettingsContext.practiceVisibility.
☑ Z-order persistente + bringToFront.
☑ Botón ⚙️ en cabecera overlay → open-settings event.
☑ Z-index Settings > overlay (900).
☑ Fixes de lint.
☑ Ensayo v5: PracticeWindow extraído, layout 3 columnas, transportH=96.
Iteración 2026-12-14 y anteriores
☑ Auth Supabase (registro/login/reset).
☑ Sync Supabase (subida + descarga + LWW).
☑ Library import .txt + PasteSongModal + SongEditPage.
☑ Visor: Split View, scroll independiente, karaoke, voz, modo Play.
☑ Detector de acordes (chromagrama, DFT, perfiles por instrumento).
☑ useSongSync base + songEnded + restart.
☑ Afinador inicial (pitch autocorrelación + aguja SVG + tonos referencia).
☑ Setlists localStorage.
☑ Metrónomo + Tap Tempo + grabación.
☑ Settings (tema, tipografía, espaciado).
☑ Fixes de lint acumulados.
🔧 Comandos de verificación
bash
npm run build            # compilar — sin errores TS
npm run lint             # 0 errores, 0 warnings (salvo el benigno de TS 5.9)
npm run test             # tests del parser en verde
npm run dev              # desarrollo en localhost:5173
npm run dev -- --host    # desarrollo en red local (sin HTTPS → sin micrófono en móvil)
Para móvil con micrófono/voz/PWA (HTTPS):

bash
# Opción A: túnel temporal
npx cloudflared tunnel --url http://localhost:5173

# Opción B: deploy permanente
# → Netlify / Vercel / Cloudflare Pages conectado al repo GitHub
📎 Notas de estado del proyecto
Modelo de datos: Song (con folderId, tags), Folder, Tag, Setlist (en localStorage), Section, Line, ChordPosition, ChordVariant, SectionVariant.

Sync: syncService.ts sincroniza songs + folders + tags con LWW. Setlists pendiente B1.

Persistencia local: Dexie v3 (songs, folders, tags, settings).

Settings: guitarapp-settings (localStorage) con theme, typography, spacing, practiceVisibility, tunerTuning.

Layout Ensayo: guitarapp-practice-layout-v2, guitarapp-practice-zorder-v1 (localStorage).

Pestañas Biblioteca: guitarapp-library-tabs-v1 (localStorage).

Dependencias clave: React 18, Vite 5, TypeScript 5.9, Dexie, Supabase JS, react-rnd, lucide-react, Vitest.

Warning conocido (benigno): @typescript-eslint no soporta aún TS 5.9 oficialmente. No bloquea build ni lint reales. Se resolverá con actualización del paquete.

🎯 Siguiente sesión recomendada
Ejecutar PWA-1 + PWA-2 + PWA-3 (esta prioridad) → app instalable.

Probar en móvil Android/iOS vía cloudflared.

Si todo OK → deploy permanente (Netlify o Vercel) y compartir URL.

Tras PWA cerrada, atacar A2 (Solo canción) + A5 (última canción abierta) en una sesión corta.