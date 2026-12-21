
1. Instala las dependencias de Electron en tu proyecto

Abre la terminal integrada en Visual Studio Code y ejecuta:
bash
npm install -D electron electron-builder wait-on concurrently
Usa el código con precaución.

2. Ajusta vite.config.ts para rutas relativas

Electron carga los archivos desde el disco duro (file://), por lo que necesita base: './' en Vite:
typescript
// Añade base: './' dentro de defineConfig en vite.config.ts
export default defineConfig({
  base: './',
  // ... el resto de tu configuración (plugins, resolve) se mantiene igual
});
Usa el código con precaución.

3. Crea el archivo principal de Electron (electron/main.cjs)

Crea una carpeta llamada electron en la raíz de tu proyecto y dentro crea main.cjs:
javascript
const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Carga la aplicación compilada de Vite
  win.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
Usa el código con precaución.

4. Configura package.json para generar el .exe

Añade "main" y la sección "build" a tu package.json, además del script "dist:win":
json
{
  "name": "guitar-pwa",
  "version": "0.1.0",
  "main": "electron/main.cjs",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "dist:win": "npm run build && electron-builder --win"
  },
  "build": {
    "appId": "com.guitarbook.app",
    "productName": "GuitarBook",
    "files": [
      "dist/**/*",
      "electron/**/*"
    ],
    "win": {
      "target": "nsis"
    }
  }
}
Usa el código con precaución.
(Nota: Asegúrate de que tu archivo .env.local tenga tus credenciales de Supabase antes de compilar, ya que Vite las incrustará dentro del .exe al hacer npm run build).

5. Compila el instalador .exe

Ejecuta en la terminal de VSC:
bash
npm run dist:win
Usa el código con precaución.
Al terminar, aparecerá una carpeta llamada release/ en tu proyecto con un archivo similar a GuitarBook Setup 0.1.0.exe. Ese archivo es un instalador completo listo para llevar en un USB o subir a la nube.

Opción 2: Subir el .exe a tu repositorio de GitHub (Releases)

Para descargarlo cómodamente en el otro PC desde tu repositorio sin subir archivos pesados al código:
1. Ve a tu repositorio en GitHub y haz clic en Releases (en la barra lateral derecha) -> Create a new release.
2. Ponle una etiqueta de versión (ej. v0.1.0) y un título.
3. Arrastra el archivo GuitarBook Setup 0.1.0.exe (de tu carpeta release/) al cuadro de archivos adjuntos (Attach binaries).
4. Haz clic en Publish release.
5. En el otro PC, entra a tu GitHub, ve a Releases, descarga el .exe y haz doble clic para instalarlo en Windows.

Alternativa rápida sin .exe (Instalación PWA directa)

Como tu proyecto ya tiene vite-plugin-pwa, si lo subes gratis a Vercel o Netlify conectado a tu GitHub:
1. Abres la URL de tu app en Chrome o Edge en el otro PC.
2. En la barra de direcciones derecha aparecerá un icono de "Instalar GuitarBook" (un monitor con una flecha hacia abajo).
3. Al pulsarlo, Windows lo instala en el Menú Inicio y en el escritorio como una aplicación independiente con su propia ventana, sin barras de navegador y funcionando offline, sin necesidad de generar ni actualizar archivos .exe.
