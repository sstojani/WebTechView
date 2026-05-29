@echo off
setlocal

cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  echo Install Node.js 18 or newer from https://nodejs.org/ and try again.
  pause
  exit /b 1
)

echo Starting WebTechView API...
echo.
if "%WEBTECHVIEW_API_KEYS%"=="" set WEBTECHVIEW_API_KEYS=dev-local-key

echo Open this in your browser or API client:
echo   http://localhost:3000/
echo.
echo Scan example:
echo   http://localhost:3000/api/scan?url=https://wordpress.org
echo.
echo API key for local testing:
echo   %WEBTECHVIEW_API_KEYS%
echo.
echo Send it as:
echo   X-API-Key: %WEBTECHVIEW_API_KEYS%
echo.
echo Press Ctrl+C to stop the server.
echo.

node src/server.js

echo.
echo Server stopped.
pause
