📱 Prueba en móvil: Instrucciones paso a paso
Opción A — Prueba rápida en red local (mismo WiFi, sin instalar nada)
Averigua la IP de tu PC1. En la terminal del PC1:

bash
ipconfig
Busca el campo "Dirección IPv4" de tu adaptador WiFi. Será algo como 192.168.1.45.

Arranca Vite expuesto a la red. En lugar de npm run dev, ejecuta:

bash
npm run dev -- --host
Verás algo como:

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://169.254.212.22:5173/
  ➜  Network: http://192.168.1.120:5173/ (ESTA ES LA FUNCIONAL)
  ➜  Network: http://172.26.176.1:5173/
  ➜  press h + enter to show help


Conecta el móvil a la misma WiFi que el PC1.

Abre la URL en el navegador del móvil (Chrome en Android, Safari en iOS). Deberías ver la app.

Inicia sesión con la misma cuenta (rotok1973@yahoo.es o gmail.com). Al pulsar "Sincronizar ahora", las canciones deberían aparecer desde Supabase.

Problemas comunes:

Si no carga, comprueba que el firewall de Windows permita conexiones al puerto 5173. Windows te lo preguntará la primera vez: acepta.

Si el móvil y el PC no están en la misma red (invitados, VPN), no funcionará. Cambia a la red principal.

Si el navegador del móvil dice "no seguro" (https), es normal — en red local va por HTTP, y algunas APIs (micrófono) requieren HTTPS. El afinador y el modo Play no funcionarán por HTTP en el móvil; la biblioteca y el visor sí.

Opción B — Prueba con HTTPS real (necesaria para micrófono y PWA)
Las APIs de micrófono (getUserMedia) y el Service Worker (PWA) solo funcionan en HTTPS o en localhost. Para probar el afinador y el Modo Play en el móvil necesitas HTTPS. Dos opciones:

B1 — Túnel con ngrok (rápido, sin instalar nada en el móvil):

Instala ngrok o usa npx ngrok http 5173.

Copia la URL HTTPS que te da (https://xxxx.ngrok.io).

Ábrela en el móvil. Todas las APIs funcionarán.

B2 — Túnel con Cloudflare (gratis, sin cuenta):

bash
npx cloudflared tunnel --url http://localhost:5173
Te da una URL HTTPS temporal. Ábrela en el móvil.

Nota importante: El modo Play y el afinador dependerán de que el móvil tenga micrófono (obviamente) y de los permisos del navegador. Si abres la URL en Safari iOS, el SpeechRecognition (karaoke por voz) no está soportado; en Chrome Android sí.

Opción C — Convertirla en PWA e instalarla (recomendado para el siguiente paso)
Esto es lo que haremos en el próximo prompt. Una vez sea PWA:

Se instala en la pantalla de inicio del móvil como una app.

Funciona offline (con las canciones ya descargadas en Dexie).

Al abrirla, no necesitas escribir la URL cada vez.

Para eso necesitaremos: manifest.json, iconos, Service Worker (con Workbox o vite-plugin-pwa), y servirla por HTTPS. Ahí es donde ngrok/Cloudflare se vuelven imprescindibles en pruebas.