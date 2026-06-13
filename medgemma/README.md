# MedGemma local runner (Windows)

Run [google/medgemma-4b-it](https://huggingface.co/google/medgemma-4b-it) locally for text prompts. Designed for CLI and **n8n** `Execute Command` nodes.

## Prerequisites

- **Python 3.10+** (64-bit)
- **~10 GB disk** for model weights (first run downloads from Hugging Face)
- **RAM**: 16 GB+ recommended for CPU; **8 GB+ VRAM** if using NVIDIA GPU
- **Hugging Face account** with access to MedGemma (gated model)

## 1. Accept model access

1. Log in at [huggingface.co](https://huggingface.co)
2. Open [google/medgemma-4b-it](https://huggingface.co/google/medgemma-4b-it)
3. Accept the Health AI Developer Foundations terms

## 2. Create virtual environment

Open **PowerShell** in this folder (`medgemma`):

```powershell
cd C:\Users\hp\Downloads\doctor_system\medgemma
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

### Install PyTorch (choose one)

**CPU only** (no NVIDIA GPU):

```powershell
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

**NVIDIA GPU (CUDA 12.x)** — faster inference:

```powershell
pip install torch --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt
```

## 3. Log in to Hugging Face

```powershell
pip install huggingface_hub
.\.venv\Scripts\hf.exe auth login
```

Paste your [access token](https://huggingface.co/settings/tokens) (read access is enough).

## Production workflow (Doctor System API)

**Do not call `run_medgemma.py` directly in production.** The backend enforces:

1. `POST /ocr` — file → extracted text + `ocr_id`
2. `POST /medgemma` — **`ocr_id` only** (no raw text/images)
3. `POST /predict` — **`medgemma_id` only**

Or one call: `POST /pipeline/run` (same strict order on the server).

Standalone CLI below is for **local debugging only**.

## 4. Run a prompt (debug only)

```powershell
.\.venv\Scripts\Activate.ps1
python run_medgemma.py "What are common causes of elevated WBC?"
```

Optional flags:

```powershell
python run_medgemma.py --max-tokens 256 "Summarize: Hb 11.2, WBC 12.5"
python run_medgemma.py --model google/medgemma-4b-it "Your question"
```

- Progress/logs go to **stderr**
- Model answer goes to **stdout** (for n8n)

**First run** downloads weights and can take several minutes.

## 5. n8n integration

In an **Execute Command** node:

| Field | Value |
|--------|--------|
| Command | `C:\Users\hp\Downloads\doctor_system\medgemma\.venv\Scripts\python.exe` |
| Arguments | `C:\Users\hp\Downloads\doctor_system\medgemma\run_medgemma.py "{{ $json.prompt }}"` |

Or one line:

```text
C:\Users\hp\Downloads\doctor_system\medgemma\.venv\Scripts\python.exe C:\Users\hp\Downloads\doctor_system\medgemma\run_medgemma.py "{{ $json.prompt }}"
```

Use the **full paths** to your `python.exe` and `run_medgemma.py`.

**Note:** Each n8n run starts a new process and **reloads the model** (~1–3 min on CPU). For production, consider a small HTTP wrapper or a long-running worker.

## Environment variables (optional)

| Variable | Default | Description |
|----------|---------|-------------|
| `MEDGEMMA_MODEL_ID` | `google/medgemma-4b-it` | Hugging Face model id |
| `MEDGEMMA_MAX_TOKENS` | `512` | Default max new tokens |
| `HF_TOKEN` | — | Token if not using `.\.venv\Scripts\hf.exe auth login` |

## Troubleshooting

| Issue | Fix |
|--------|-----|
| Gated repo / 401 | Accept terms on HF model page + `.\.venv\Scripts\hf.exe auth login` |
| Out of memory | Use GPU, or `--max-tokens 128`, or close other apps |
| Slow on CPU | Normal for 4B; use NVIDIA GPU + CUDA torch |
| `transformers` version error | `pip install -U "transformers>=4.50.0"` |

## Files

- `run_medgemma.py` — main script
- `requirements.txt` — Python dependencies
- `.venv/` — local virtual environment (created by you)
