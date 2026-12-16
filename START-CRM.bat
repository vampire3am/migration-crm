@echo off
powershell -ExecutionPolicy Bypass -File "%~dp0start.ps1"
start http://localhost:3100
pause
