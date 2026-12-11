# GuitarAPP

GuitarAPP es una aplicación web para organizar canciones, visualizar acordes y tablaturas, practicar con metrónomo y seguimiento de audio, y usar un afinador de guitarra desde el navegador.

## Stack tecnológico

- Vite
- React 18
- TypeScript
- Dexie (IndexedDB para almacenamiento local)
- Web Audio API
- React Router
- Web Speech API para el modo Karaoke por voz
- Supabase disponible como integración de servicios

## Requisitos

- Node.js 20 LTS o superior
- npm 10 o superior
- Navegador moderno (Chrome o Edge recomendados)
- Permiso de micrófono para afinador, captura de audio y voz

## Instalación y ejecución

```bash
npm install
npm run dev
```

Vite mostrará la dirección local de desarrollo, normalmente `http://localhost:5173`.

## Configuración opcional de Supabase

Crea un archivo `.env.local` en la raíz y añade:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon
```

Reinicia el servidor después de cambiar las variables de entorno.

## Guía rápida de uso

### Importar canciones

Abre **Biblioteca** y pega una canción en formato texto con secciones, acordes y opcionalmente tablatura. GuitarAPP analiza el contenido y lo guarda localmente con Dexie.

### Modo Play

Abre una canción y activa **Modo Play (Beta)**. La app intenta seguir el acorde detectado por el micrófono y centra automáticamente la línea activa dentro del panel de letra. También puedes avanzar o retroceder manualmente.

Si el reconocimiento de audio falla, activa **Auto-scroll manual** y ajusta la velocidad en píxeles por segundo.

### Afinador

Entra en **Afinador**, permite el acceso al micrófono y toca una cuerda. El afinador muestra la nota más cercana y su desviación de afinación.

### Ensayo

En **Ensayo** puedes configurar el metrónomo, ajustar BPM y usar el medidor de nivel de audio. Desde esta sección también puedes iniciar una grabación local de práctica.

### Karaoke por voz

Activa **Karaoke por voz** dentro del visor. El reconocimiento utiliza la Web Speech API y puede requerir Chrome o Edge, conexión a internet y permiso de micrófono.

## Comandos disponibles

- `npm run dev`: servidor de desarrollo
- `npm run build`: comprobar TypeScript y crear la compilación
- `npm run preview`: previsualizar la compilación
- `npm run test`: ejecutar las pruebas con Vitest
- `npm run lint`: ejecutar ESLint
- `npm run format`: formatear código fuente y documentación