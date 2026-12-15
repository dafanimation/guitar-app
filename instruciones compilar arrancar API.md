# Si es la primera vez en este PC (o el otro PC añadió dependencias)

npm install

# Arrancar en desarrollo (con recarga en caliente)

npm run dev

#Vite mostrará algo así:

text
➜  Local:   http://localhost:5173/
➜  Network: http://192.168.1.120:5173/
Abre http://localhost:5173/ en el navegador del PC. Listo.

Si quieres verlo también desde el móvil (misma WiFi)
bash
npm run dev -- --host
Copia la URL de Network (ej. http://192.168.1.120:5173/) y ábrela en el navegador del móvil.

# Comandos de validación rápida (antes de commit)

npm run lint     # comprueba ESLint
npm run test     # ejecuta Vitest (tests del parser)
npm run build    # verifica que compila en producción

# Commit
# En PC2 al terminar:
---------
git add .
git commit -m "Fixes UI ventanas, editor, chunks"
git push

# En PC1 al empezar:
git pull
npm install    # si hay dependencias nuevas
npm run dev -- --host

---------------
3. Ver en móvil con HTTPS (necesario para micrófono/PWA)
Si  vas a probar el Afinador o el Modo Play con micrófono en el móvil, necesitas HTTPS. Dos opciones sin instalar nada permanente:

Opción A — Cloudflare Tunnel (gratis, sin cuenta)
bash
npx cloudflared tunnel --url http://localhost:5173
Te dará una URL tipo https://algo-aleatorio.trycloudflare.com. Ábrela en el móvil. El micrófono funcionará.

Opción B — ngrok
bash
npx ngrok http 5173
Te dará una URL https://xxxx.ngrok.io. (Requiere cuenta gratuita de ngrok la primera vez.)

🎯 Cuando convirtamos la app en PWA y la despleguemos (Netlify/Vercel/GitHub Pages), ya tendrás una URL https:// permanente y no necesitarás túneles.