@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing project dependencies...
  call npm.cmd install
  if errorlevel 1 pause & exit /b 1
)
echo Starting HaulPilot 360...
call npm.cmd run dev
pause
