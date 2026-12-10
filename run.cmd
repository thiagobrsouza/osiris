@echo off
rem Atalho para Windows: run <comando>  (chama run.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run.ps1" %*
exit /b %ERRORLEVEL%
