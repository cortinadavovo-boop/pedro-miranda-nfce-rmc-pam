@echo off
cd /d "%~dp0"
call _srv.bat
start "" msedge --app=http://localhost:3000/cadprodutos.html
