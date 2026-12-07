@echo off
title Garden Designer
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies, first run only...
  call npm install || goto :error
)

echo Building and starting Garden Designer. Close the app window to finish.
call npm run preview || goto :error
exit /b 0

:error
echo.
echo Garden Designer failed to start. See the messages above.
pause
exit /b 1
