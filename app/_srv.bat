@echo off
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs"
netstat -ano | find ":3000 " | find "LISTENING" >nul || (start "NFC-e RMC Servidor" /min node --disable-warning=ExperimentalWarning server.js & timeout /t 2 /nobreak >nul)
