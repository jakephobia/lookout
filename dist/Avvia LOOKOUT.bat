@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title LOOKOUT - server locale

rem --- Controllo file della build (nessuna dipendenza npm richiesta a runtime) ---
if not exist "index.html" (
  echo.
  echo Errore: index.html mancante nella cartella dist.
  echo La build non e' completa.
  echo.
  pause
  exit /b 1
)
if not exist "_assets\main.js" (
  echo.
  echo Errore: build incompleta, manca _assets\main.js.
  echo.
  pause
  exit /b 1
)
if not exist "_assets\main.css" (
  echo.
  echo Errore: build incompleta, manca _assets\main.css.
  echo.
  pause
  exit /b 1
)

if not defined LOCALAPPDATA set "LOCALAPPDATA=%USERPROFILE%\AppData\Local"
set "NODE_VERSION=22.12.0"
set "NODE_DIR=%LOCALAPPDATA%\LOOKOUT\runtime"
set "NODE_HOME=%NODE_DIR%\node-v%NODE_VERSION%-win-x64"
set "NODE_PORTABLE=%NODE_HOME%\node.exe"
set "NODE_URL=https://nodejs.org/dist/v%NODE_VERSION%/node-v%NODE_VERSION%-win-x64.zip"
set "NODE_ZIP=%NODE_DIR%\node-v%NODE_VERSION%-win-x64.zip"
set "NODE_EXE="

rem --- 1) Node di sistema, se presente ---
for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%I"
if defined NODE_EXE goto run

rem --- 2) Node portabile gia' scaricato in area utente ---
if exist "%NODE_PORTABLE%" set "NODE_EXE=%NODE_PORTABLE%"
if defined NODE_EXE goto run

rem --- 3) Scarica Node portabile in area utente: nessun admin, nessun installer, nessuna modifica a PATH/registro ---
echo.
echo Node.js non trovato: scarico la versione portabile in area utente...
echo (nessuna installazione di sistema, nessun privilegio admin richiesto)
echo.
if not exist "%NODE_DIR%" mkdir "%NODE_DIR%" >nul 2>nul
if exist "%NODE_ZIP%" del /f /q "%NODE_ZIP%" >nul 2>nul

set "DOWNLOADED="
where curl.exe >nul 2>nul
if errorlevel 1 goto ps_download
curl.exe -fL --retry 2 --connect-timeout 20 -o "%NODE_ZIP%" "%NODE_URL%"
if not errorlevel 1 if exist "%NODE_ZIP%" set "DOWNLOADED=1"
if defined DOWNLOADED goto extract_node

:ps_download
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%NODE_URL%' -OutFile '%NODE_ZIP%' -UseBasicParsing; exit 0 } catch { exit 1 }" >nul 2>nul
if not errorlevel 1 if exist "%NODE_ZIP%" set "DOWNLOADED=1"
if not defined DOWNLOADED goto download_fail

:extract_node
echo Estrazione di Node.js portabile...
where tar.exe >nul 2>nul
if errorlevel 1 goto ps_extract
tar.exe -xf "%NODE_ZIP%" -C "%NODE_DIR%"
if not errorlevel 1 goto extract_done
goto ps_extract

:ps_extract
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Expand-Archive -LiteralPath '%NODE_ZIP%' -DestinationPath '%NODE_DIR%' -Force; exit 0 } catch { exit 1 }"
if errorlevel 1 goto extract_fail

:extract_done
del /f /q "%NODE_ZIP%" >nul 2>nul
if exist "%NODE_PORTABLE%" set "NODE_EXE=%NODE_PORTABLE%"
if not defined NODE_EXE goto download_fail

:run
title LOOKOUT - server locale
"%NODE_EXE%" server.js
if errorlevel 1 (
  echo.
  echo Il server si e' chiuso con un errore.
  pause
)
goto :eof

:download_fail
echo.
echo Download di Node.js portabile non riuscito.
echo Possibili cause: rete aziendale/proxy che blocca nodejs.org o policy restrittive.
echo Non e' stata tentata alcuna installazione di sistema.
echo Alternativa: copia una versione portabile di Node in:
echo   %NODE_HOME%
echo oppure chiedi all'IT un node.exe portabile.
echo.
pause
exit /b 1

:extract_fail
echo.
echo Estrazione di Node.js non riuscita (archivio corrotto o policy restrittive).
echo Riprova o copia manualmente Node portabile in:
echo   %NODE_HOME%
echo.
pause
exit /b 1
