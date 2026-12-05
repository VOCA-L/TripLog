@echo off
rem TripLog dev launcher (double-click = desktop window).
rem   dev.bat        desktop window
rem   dev.bat web    browser mode
rem   dev.bat demo   browser demo with sample data


powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1" %*
if errorlevel 1 pause
