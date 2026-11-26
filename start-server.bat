@echo off
title Scout Dashboard Local Server
echo ========================================================
echo   Scout Dashboard Local Server
echo ========================================================
echo.
echo   On your PC (Browser):
echo     Dashboard:  http://localhost:3000
echo     Records:    http://localhost:3000/Records
echo     Mobile App: http://localhost:3000/mobile
echo.
echo   On your Phone / Tablet (same Wi-Fi):
echo     Dashboard:  http://192.168.10.222:3000
echo     Records:    http://192.168.10.222:3000/Records
echo     Mobile App: http://192.168.10.222:3000/mobile
echo     Register:   http://192.168.10.222:3000/mobile/register
echo.
echo ========================================================
echo   Starting server on port 3000...
echo   (Press Ctrl+C to stop the server)
echo ========================================================
echo.
node local-server.cjs
pause
