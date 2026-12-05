# TripLog dev launcher.
#   .\dev.ps1          desktop window (Tauri, real Firebase from .env)
#   .\dev.ps1 web      browser at http://localhost:1420
#   .\dev.ps1 demo     browser demo with sample data (ignores .env)
#   .\dev.ps1 phone    open on your phone (same Wi-Fi), real Firebase
#   .\dev.ps1 phone-demo  same, with sample data
param([ValidateSet('app', 'web', 'demo', 'phone', 'phone-demo')][string]$Mode = 'app')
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
  { $_ -in 'phone', 'phone-demo' } {
    $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
      Select-Object -ExpandProperty IPAddress
    Write-Host ''
    Write-Host '휴대폰(같은 Wi-Fi)에서 아래 주소를 여세요:' -ForegroundColor Cyan
    foreach ($ip in $ips) { Write-Host "  http://${ip}:1420" -ForegroundColor Green }
    Write-Host '  (Windows 방화벽 창이 뜨면 "개인 네트워크" 허용)' -ForegroundColor DarkGray
    if ($Mode -eq 'phone') {
      Write-Host '  실제 로그인은 Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 위 IP를 추가해야 해요.' -ForegroundColor Yellow
    } else {
      $env:VITE_FIREBASE_API_KEY = ''; $env:VITE_FIREBASE_PROJECT_ID = ''; $env:VITE_FIREBASE_APP_ID = ''
    }
    Write-Host '  종료는 Ctrl+C' -ForegroundColor DarkGray
    npx vite --host 0.0.0.0 --port 1420 --strictPort
  }
  'demo' {
    Write-Host '데모 모드(샘플 데이터): http://localhost:1420 (종료는 Ctrl+C)' -ForegroundColor Cyan
    $env:VITE_FIREBASE_API_KEY = ''; $env:VITE_FIREBASE_PROJECT_ID = ''; $env:VITE_FIREBASE_APP_ID = ''
    Start-Process 'http://localhost:1420'
    npm run dev
  }
}
