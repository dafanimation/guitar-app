//Una vez configurado, cada vez que hagas cambios en tu código (o pidas a la IA que los haga), el flujo para guardarlos en la nube será siempre el mismo:
**INICIAL
Método 1: Usando la Terminal de VS Code (Recomendado)
Abre la terminal integrada en VS Code (Ctrl + ñ o Terminal -> New Terminal) y asegúrate de estar en la carpeta raíz del proyecto (donde está el package.json).

1. Inicializar Git en tu proyecto local:
Si aún no lo has hecho, inicializa el repositorio:

bash
git init
2. Preparar y guardar los archivos (Commit inicial):
Añade todos los archivos al área de preparación y crea tu primer commit:

bash
git add .
git commit -m "Fase 8 completada: App base, visor, modo ensayo, afinador y banco de acordes"
3. Crear el repositorio en la nube (GitHub):

Ve a GitHub e inicia sesión.

Haz clic en el botón "+" (arriba a la derecha) y selecciona "New repository".

Ponle un nombre (ej. guitar-app).

NO marques las casillas de "Add a README file", "Add .gitignore" o "Choose a license" (ya los tenemos en local).

Haz clic en "Create repository".

4. Vincular tu proyecto local con GitHub:
Copia la URL del repositorio que te da GitHub y ejecuta estos comandos (sustituye la URL por la tuya):

bash
# Renombrar la rama principal a 'main' (estándar actual)
git branch -M main

# Conectar tu carpeta local con el repositorio remoto
git remote add origin https://github.com/dafanimation/guitar-app.git

# Subir los archivos
git push -u origin main

** ACTUALIZAR
git add .
git commit -m "Descripción de lo que has cambiado (ej. Añadido auto-scroll manual)"
git push