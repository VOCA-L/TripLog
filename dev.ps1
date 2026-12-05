# TripLog dev launcher.
#   .\dev.ps1          desktop window (Tauri, real Firebase from .env)
#   .\dev.ps1 web      browser at http://localhost:1420
#   .\dev.ps1 demo     browser demo with sample data (ignores .env)
param([ValidateSet('app', 'web', 'demo')][string]$Mode = 'app')
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

# Rust may not be on PATH in a fresh shell right after installing rustup.
$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
if ((Test-Path $cargoBin) -and ($env:Path -notlike "*$cargoBin*")) { $env:Path = "$cargoBin;$env:Path" }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js가 없어요. https://nodejs.org 에서 설치해 주세요.' }
if (-not (Test-Path 'node_modules')) {
  Write-Host '처음 실행: 패키지 설치 중 (npm install)...' -ForegroundColor Cyan
  npm install
  if ($LASTEXITCODE -ne 0) { throw 'npm install 실패' }
}
if ($Mode -notlike '*demo' -and -not (Test-Path '.env')) {
  Write-Host '.env 파일이 없어서 데모 모드로 열려요. 설정 방법: docs\SETUP.ko.md' -ForegroundColor Yellow
}

# Free the dev port if an old dev server is still running.
$old = Get-NetTCPConnection -LocalPort 1420 -State Listen -ErrorAction SilentlyContinue
if ($old) { $old | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }

switch ($Mode) {
  'app' {
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Rust가 없어요. winget install Rustlang.Rustup 후 다시 실행해 주세요.' }
    Write-Host 'TripLog 데스크톱 창을 여는 중... (첫 실행은 몇 분 걸려요, 종료는 Ctrl+C)' -ForegroundColor Cyan
    npm run app:dev
  }
  'web' {
    Write-Host '브라우저 모드: http://localhost:1420 (종료는 Ctrl+C)' -ForegroundColor Cyan
    Start-Process 'http://localhost:1420'
    npm run dev
  }
  'demo' {
    Write-Host '데모 모드(샘플 데이터): http://localhost:1420 (종료는 Ctrl+C)' -ForegroundColor Cyan
    $env:VITE_FIREBASE_API_KEY = ''; $env:VITE_FIREBASE_PROJECT_ID = ''; $env:VITE_FIREBASE_APP_ID = ''
    Start-Process 'http://localhost:1420'
    npm run dev
  }
}
