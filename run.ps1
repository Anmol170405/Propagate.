# One-command start for Windows. First run installs everything; later runs are fast.
$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$py = Join-Path $backend "venv\Scripts\python.exe"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host "Docker Desktop is not installed." -ForegroundColor Red; exit 1 }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Docker Desktop is not running. Open it, wait until it says running, then run this again." -ForegroundColor Red; exit 1 }

Set-Location $backend
docker compose up -d
if (-not (Test-Path $py)) {
  Write-Host "First run: creating virtual environment and installing packages (this takes a while)..."
  python -m venv venv
  & $py -m pip install -r requirements.txt
}
if (-not (Test-Path ".env")) { Copy-Item "..\.env.example" ".env" }

$ok = $false
for ($i = 0; $i -lt 20; $i++) {
  & $py -m alembic upgrade head
  if ($LASTEXITCODE -eq 0) { $ok = $true; break }
  Write-Host "Waiting for the database..."
  Start-Sleep -Seconds 3
}
if (-not $ok) { Write-Host "Database migration failed. Check that Docker is running." -ForegroundColor Red; exit 1 }

if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
  Set-Location $frontend
  npm install
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backend'; & '$py' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$frontend'; npm run dev"
Start-Sleep -Seconds 6
Start-Process "http://localhost:5173"
Write-Host "Running. Close the two server windows to stop, then run: docker compose down (inside backend)."
