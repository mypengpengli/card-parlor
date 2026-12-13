@echo off
setlocal
cd /d "%~dp0"
if not defined TAPTAP_DEV_ID set /p "TAPTAP_DEV_ID=TapTap developer ID: "
if not defined TAPTAP_APP_ID set /p "TAPTAP_APP_ID=TapTap app ID: "
node ops/tap.cjs draft-qr
if errorlevel 1 pause
