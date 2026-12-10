@echo off
cd /d "%~dp0"
call _srv.bat
netstat -ano | find ":3002 " | find "LISTENING" >nul || start "Agente TEF" /min node agente.js
timeout /t 2 /nobreak >nul
start "" msedge --app=http://localhost:3002/
