@echo off
title ApnaBuzz - Har Thali Mein Buzz
cd /d "%~dp0"

if not exist "server\.env" (
  copy "server\.env.example" "server\.env" >nul
  echo Created server\.env from template.
)

if not exist "server\node_modules" (
  echo Installing server packages ^(first time only^)...
  call npm install --prefix server
)

if not exist "client\dist\index.html" (
  echo Building customer + admin pages ^(first time only^)...
  if not exist "client\node_modules" call npm install --prefix client
  call npm run build --prefix client
)

echo.
echo Starting ApnaBuzz on http://localhost:5000
echo Admin panel:     http://localhost:5000/admin
echo.
start "" "http://localhost:5000"
node server\src\server.js
pause
