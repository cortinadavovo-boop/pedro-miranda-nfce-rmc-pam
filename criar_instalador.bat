@echo off
chcp 65001 >nul
title Instalador NFC-e RMC
set "DEST=%LOCALAPPDATA%\NFC-e RMC"
echo === Instalador NFC-e RMC (PDV, Orcamentos, Ordens de Servico, Contas a Receber, Agente TEF) ===
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado. Tentando instalar com o winget...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  echo.
  echo Se a instalacao terminou, FECHE esta janela e execute este arquivo novamente.
  pause
  exit /b 1
)
for /f %%v in ('node -p "process.versions.node.split('.')[0]"') do set NV=%%v
if %NV% LSS 22 (
  echo Node.js %NV% e antigo. Instale o Node.js 22 ou superior em nodejs.org e tente de novo.
  pause
  exit /b 1
)
if not exist "%DEST%" mkdir "%DEST%"
xcopy /e /y /i "%~dp0app" "%DEST%" >nul
if errorlevel 1 (
  echo Falha ao copiar arquivos.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%DEST%\atalhos.ps1" "%DEST%"
echo.
echo Instalado em: %DEST%
echo Atalhos criados na area de trabalho: NFC-e RMC, Cadastro de Produtos, Orcamentos RMC, Ordens de Servico, Contas a Receber, Agente TEF 4.1.8
echo Login: USUARIO MESTRE / senha 123
echo.
echo Para outros PCs da rede: libere a porta 3000 no firewall e acesse http://IP-DESTE-PC:3000
choice /m "Abrir o NFC-e RMC agora"
if not errorlevel 2 call "%DEST%\nfce.bat"
