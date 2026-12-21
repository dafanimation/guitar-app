# GuitarAPP · Guía rápida de tokens y temas

## Estructura
- `tokens.css` — variables NO color (spacing, radius, tipografía, motion, z-index)
- `themes.css` — variables de color por tema + tokens de gadgets
- `gadgets/*.css` — estilos de widgets del Modo Ensayo, uno por archivo

## Cambiar tema
```js
document.documentElement.dataset.theme = 'black';  // default
document.documentElement.dataset.theme = 'white';
document.documentElement.dataset.theme = 'clasic';
document.documentElement.dataset.theme = 'pop';
document.documentElement.dataset.theme = 'custom';
Editar CUSTOM
Abre themes.css → bloque [data-theme="custom"]. Cambia los valores
que quieras y activa con dataset.theme = 'custom'.

Sobrescribir un token suelto (sin tocar el tema)
En cualquier CSS del proyecto (o inline en un elemento):

css
[data-theme="black"] {
  --color-brand: #f472b6; /* cambia la marca en TODA la app */
}
Sobrescribir un gadget concreto
Ej.: sólo el color de acento del afinador en POP.

css
[data-theme="pop"] {
  --gadget-tuner-accent: #00ff9c;
}
Cómo REVISAR qué estilos afectan a un elemento
DevTools → Elements → selecciona el elemento → pestaña Styles.
Ahí ves las reglas aplicadas; la columna derecha indica el archivo
(components.css:123, gadgets/tuner.css:45…).

Pestaña Computed del mismo panel: busca --color- o --gadget-.
Muestra el valor resuelto (ej. --gadget-tuner-accent: #16a34a) y
de qué archivo viene.

Consola → getComputedStyle(document.querySelector('.tuner-window'))
Devuelve todas las variables aplicadas a ese nodo.

Cambio rápido sin recargar en consola:

js
document.documentElement.style.setProperty('--gadget-tuner-accent', 'magenta');
Ver la hoja activa de un componente: en DevTools, click en la
etiqueta del archivo (ej. tuner.css) abre la fuente exacta.

Mapa rápido: qué archivo ver por "aspecto visual"
Quiero revisar…	Archivo
Cabecera app, topbar, page paddings	components.css (topbar)
Botón primary, icon-button, hover	components.css (icon-button, button)
Letras y acordes (ChordLine)	song-player.css
Barra de progreso del acorde activo	song-player.css (.chord-progress-*)
Ventanas flotantes / Modo Ensayo header	song-player.css (.practice-*)
Biblioteca, sidebar, song-picker	library.css
Drawer de ajustes	settings.css
Ventana Transport	gadgets/transport.css
Metrónomo (beats, BPM)	gadgets/metronome.css
Afinador (arco, cuerdas, luz)	gadgets/tuner.css
Detector (cards, energía)	gadgets/detector.css
MIDI (uploader + pistas togglables)	gadgets/midi.css
Audio (meter, spectrum, record)	gadgets/audio.css
Banco de acordes / diagramas	gadgets/chord-bank.css
Tablaturas	gadgets/tabs.css
Cambiar color de toda la app	themes.css (bloque del tema activo)
Cambiar tamaños / radios / spacing	tokens.css
Cambiar el acento de UN gadget	themes.css (bloque :root { --gadget-* })
Escala de spacing (usa tokens siempre)
--space-1 (4px) · --space-2 (8px) · --space-3 (12px) · --space-4 (16px)
--space-5 (20px) · --space-6 (24px) · --space-7 (32px) · --space-8 (48px) · --space-9 (64px)

Escala de controles (alturas de botones/inputs)
--control-xs (24) · --control-sm (28) · --control-md (34) · --control-lg (42) · --control-xl (52)

Breakpoints (documentados — usar literales en @media)
600px (mobile) · 768px (tablet) · 900px (desktop) · 1024px (wide)

Compatibilidad hacia atrás
Los aliases --bg-color, --surface-color, --text-color, --muted-text,
--border-color, --accent-color siguen funcionando (apuntan a los nuevos
tokens en el bloque :root de tokens.css). Puedes migrar código a los
nuevos nombres --color-* sin romper nada.

text

---

## 5 · Cómo revisar características visuales (respuesta corta a tu pregunta)

1. **DevTools → Elements → selecciona el nodo → Styles** → columna derecha indica `archivo.css:línea`. Ahí ves **qué archivo** aplica cada regla.
2. **Pestaña Computed → busca `--`** → lista de tokens resueltos en ese nodo (ej. `--gadget-tuner-accent: #16a34a`).
3. **Consola → `getComputedStyle(document.querySelector('.tuner-window'))`** → todas las variables efectivas.
4. **Prueba rápida sin recargar** →  
   `document.documentElement.style.setProperty('--gadget-tuner-accent', 'magenta')`
5. **Cambiar de tema en vivo** →  
   `document.documentElement.dataset.theme = 'pop'`
6. **Encontrar quién pinta algo** → `grep` en `src/styles/` por la clase (p. ej. `.midi-track-toggle` → `gadgets/midi.css`).

La tabla "Mapa rápido" del `TOKENS.md` te dice **a qué archivo mirar** según qué zona de la UI quieras tocar.

---

¿Quieres que **migre los archivos TSX** a los nuevos nombres (`--color-*` en lugar de los aliases) o los dejo usando el bloque de compatibilidad? Con el alias funcionan sin tocar nada — solo migra si quieres código "limpio". Dime y sigo.