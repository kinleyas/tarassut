@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Telefondan erişim için: aynı Wi-Fi'deki cihazlar erişim koduyla girer.
start "" http://localhost:4173
node server.mjs --ag
pause
