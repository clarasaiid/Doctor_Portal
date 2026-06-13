# Start backend (8002) + Paddle OCR (8001) for local development
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$venv = Join-Path (Split-Path -Parent $root) ".venv\Scripts\python.exe"
$ocrDir = Join-Path $root "paddle_ocr_backend"
$backendDir = Join-Path $root "backend"

$env:PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK = "True"
$env:PADDLE_OCR_FAST = "1"

Write-Host "Starting Paddle OCR on http://127.0.0.1:8001 ..."
Start-Process -FilePath $venv -ArgumentList "-m","uvicorn","main:app","--host","127.0.0.1","--port","8001" -WorkingDirectory $ocrDir -WindowStyle Normal

Start-Sleep -Seconds 3

Write-Host "Starting Backend on http://127.0.0.1:8002 ..."
Start-Process -FilePath $venv -ArgumentList "-m","uvicorn","main:app","--host","127.0.0.1","--port","8002" -WorkingDirectory $backendDir -WindowStyle Normal

Write-Host ""
Write-Host "Both servers launched in separate windows."
Write-Host "Frontend: cd project && npm run start-web-clear"
Write-Host "Set: EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8002"
