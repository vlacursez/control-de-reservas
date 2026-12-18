@echo off
cd /d "%~dp0"
echo Iniciando servicio de notificaciones (deje esta ventana abierta)...
start "" http://localhost:3000
node servidor_notificaciones.js
pause
