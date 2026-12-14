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

python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python 3.9 or newer is required.
    echo Install Python from https://www.python.org/downloads/ and run this file again.
    echo.
    pause
    exit /b 1
)

python -c "import aiohttp" >nul 2>&1
if errorlevel 1 (
    echo Installing required package: aiohttp...
    python -m pip install -r requirements.txt
    if errorlevel 1 (
        echo ERROR: Could not install aiohttp.
        echo Run manually: python -m pip install -r requirements.txt
        echo.
        pause
        exit /b 1
    )
)

:: Kill any previous instance recorded in server.pid (only if it is really server.py).
if exist server.pid (
    call :stop_server
    ping -n 2 127.0.0.1 >nul
)

start /B python server.py

:: Wait for the local API instead of blindly opening the browser after 2 seconds.
set /a TRIES=0
:wait_server
ping -n 2 127.0.0.1 >nul
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8765/api/games' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto server_ready
set /a TRIES+=1
if %TRIES% lss 10 goto wait_server

echo.
echo ERROR: Server did not start within 10 seconds.
echo Another program may be using port 8765, or Python is misconfigured.
call :stop_server
echo.
pause
exit /b 1

:server_ready
echo Server running at http://127.0.0.1:8765
echo Opening your browser...
echo.
start "" http://127.0.0.1:8765

echo Press ENTER to shut down the server...
powershell -NoProfile -Command "Read-Host" >nul

echo.
echo Shutting down...
call :stop_server
echo Done.
endlocal
exit /b 0

:stop_server
if not exist server.pid exit /b 0
powershell -NoProfile -Command "$procId = 0; [void][int]::TryParse((Get-Content 'server.pid' -ErrorAction SilentlyContinue), [ref]$procId); $p = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $procId) -ErrorAction SilentlyContinue; if ($p -and $p.CommandLine -match 'server\.py') { Stop-Process -Id $procId -Force }" >nul 2>&1
del server.pid >nul 2>&1
exit /b 0
