@echo off
chcp 65001 >nul
title Compilar instalador NFC-e RMC
set "ISCC="
for %%P in ("%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" "%ProgramFiles%\Inno Setup 6\ISCC.exe" "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe") do if exist %%P set "ISCC=%%~P"
if not defined ISCC (
  echo Inno Setup 6 nao encontrado. Instale em https://jrsoftware.org/isdl.php
  echo ou execute: winget install -e --id JRSoftware.InnoSetup
  pause
  exit /b 1
)
"%ISCC%" "%~dp0NFC-e-RMC.iss"
if errorlevel 1 (
  echo.
  echo Erro ao compilar. Copie a mensagem acima e envie para ajuste.
  pause
  exit /b 1
)
echo.
echo Instalador gerado em: %~dp0dist\NFC-e-RMC-Setup-1.0.0.exe
pause
