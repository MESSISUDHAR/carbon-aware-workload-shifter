$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$pgBin = "C:\Program Files\PostgreSQL\17\bin"
$pgData = Join-Path $projectRoot "backend\pgdata"
$pgPort = 5433
$dbName = "carbon_shifter"

function Test-PostgresReady {
  try {
    & "$pgBin\pg_isready.exe" -h 127.0.0.1 -p $pgPort | Out-Null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

if (!(Test-Path $pgData)) {
  Write-Host "PostgreSQL data directory not found at $pgData"
  Write-Host "Run setup once before using npm run up."
  exit 1
}

if (-not (Test-PostgresReady)) {
  Write-Host "Starting PostgreSQL on port $pgPort..."
  Start-Process -FilePath "$pgBin\postgres.exe" `
    -ArgumentList "-D `"$pgData`" -p $pgPort -h 0.0.0.0" `
    -WindowStyle Hidden
  Start-Sleep -Seconds 3
}

if (-not (Test-PostgresReady)) {
  Write-Host "PostgreSQL did not start correctly."
  exit 1
}

$exists = & "$pgBin\psql.exe" -h 127.0.0.1 -p $pgPort -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName'" postgres
if ($exists.Trim() -ne "1") {
  Write-Host "Creating database $dbName..."
  & "$pgBin\createdb.exe" -h 127.0.0.1 -p $pgPort -U postgres $dbName
}

Write-Host "Starting backend and frontend..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$projectRoot'; npm run backend:dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$projectRoot'; npm run frontend:dev -- --host 0.0.0.0 --port 5173"

Write-Host ""
Write-Host "App URLs:"
Write-Host "Frontend: http://localhost:5173"
Write-Host "Backend:  http://localhost:4000/health"
