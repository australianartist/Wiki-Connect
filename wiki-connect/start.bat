@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo   WIKI.CONNECT - starting server...
echo ============================================
echo.

where python >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python was not found on PATH.
    echo Install Python 3.9+ and run this file again.
    echo.
    pause
    exit /b 1
)

:: Kill any previous instance recorded in server.pid
if exist server.pid (
    powershell -NoProfile -Command "Stop-Process -Id ([int](Get-Content server.pid)) -Force" >nul 2>&1
    del server.pid >nul 2>&1
    timeout /t 1 /nobreak >nul
)

start /B python server.py

timeout /t 2 /nobreak >nul

echo Server running at http://127.0.0.1:8765
echo Opening your browser...
echo.
start "" http://127.0.0.1:8765

echo Press ENTER to shut down the server...
powershell -NoProfile -Command "Read-Host" >nul

echo.
echo Shutting down...
if exist server.pid (
    powershell -NoProfile -Command "Stop-Process -Id ([int](Get-Content server.pid)) -Force" >nul 2>&1
    del server.pid >nul 2>&1
)
echo Done.
endlocal
