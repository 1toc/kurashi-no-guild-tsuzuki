@echo off
cd /d "%~dp0"
where python >nul 2>&1
if %errorlevel%==0 (
  python tools\serve_nocache.py --open
) else (
  py -3 tools\serve_nocache.py --open
)
if errorlevel 1 pause
