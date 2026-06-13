# One-time MedGemma setup on Windows
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

Write-Host "Creating virtual environment..."
python -m venv .venv

$py = Join-Path $here ".venv\Scripts\python.exe"
$pip = Join-Path $here ".venv\Scripts\pip.exe"

& $py -m pip install --upgrade pip

Write-Host "Installing PyTorch (CPU build)..."
& $pip install torch --index-url https://download.pytorch.org/whl/cpu
& $pip install torchvision --index-url https://download.pytorch.org/whl/cpu

Write-Host "Installing other requirements..."
& $pip install -r requirements.txt

Write-Host ""
Write-Host "Done. Next steps:"
Write-Host "  1. Accept terms: https://huggingface.co/google/medgemma-4b-it"
Write-Host "  2. Login: .\.venv\Scripts\hf.exe auth login"
Write-Host "  3. Test:  .\.venv\Scripts\python.exe run_medgemma.py `"What is anemia?`""
