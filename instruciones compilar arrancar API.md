Si es la primera vez en este PC (o el otro PC añadió dependencias)

npm install

Arrancar en desarrollo (con recarga en caliente)

npm run dev

Vite mostrará algo así:

text
➜  Local:   http://localhost:5173/
➜  Network: http://192.168.1.120:5173/
Abre http://localhost:5173/ en el navegador del PC. Listo.

Si quieres verlo también desde el móvil (misma WiFi)
bash
npm run dev -- --host
Copia la URL de Network (ej. http://192.168.1.120:5173/) y ábrela en el navegador del móvil.