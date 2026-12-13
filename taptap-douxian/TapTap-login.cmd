@echo off
cd /d "%~dp0"
node ops/tap.cjs login
pause
