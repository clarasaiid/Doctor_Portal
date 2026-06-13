"""
MedGemma → structured clinical JSON ONLY (no free-text summarization).
Input: OCR-extracted text only.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

from feature_schema import build_medgemma_json_prompt

_REPO_ROOT = Path(__file__).resolve().parents[2]
_MEDGEMMA_DIR = _REPO_ROOT / "medgemma"
_DEFAULT_PYTHON = _MEDGEMMA_DIR / ".venv" / "Scripts" / "python.exe"
if not _DEFAULT_PYTHON.exists():
    _DEFAULT_PYTHON = Path(sys.executable)


def _medgemma_python() -> Path:
    env = os.getenv("MEDGEMMA_PYTHON", "").strip()
    return Path(env) if env else _DEFAULT_PYTHON


def _medgemma_script() -> Path:
    return _MEDGEMMA_DIR / "run_medgemma.py"


def _parse_json_from_response(text: str) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise ValueError("MedGemma returned empty response.")

    # Strip markdown code fences if present
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        text = fence.group(1).strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Find first JSON object in output
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        return json.loads(text[start : end + 1])

    raise ValueError(f"MedGemma did not return valid JSON. Preview: {text[:300]}")


def extract_structured_features_from_ocr(extracted_text: str, max_tokens: int = 1024) -> dict[str, Any]:
    """
    Run MedGemma on OCR text → structured JSON for diabetes models.
    Raises RuntimeError / ValueError on failure.
    """
    text = (extracted_text or "").strip()
    if len(text) < 20:
        raise ValueError("OCR text too short for MedGemma (minimum 20 characters).")

    prompt = build_medgemma_json_prompt(text)
    py = _medgemma_python()
    script = _medgemma_script()
    if not script.exists():
        raise RuntimeError(f"MedGemma script not found: {script}")

    # CPU inference can take minutes; fail fast and fall back to OCR lab mapping.
    timeout = int(os.getenv("MEDGEMMA_TIMEOUT_SEC", "120"))
    proc = subprocess.run(
        [str(py), str(script), "--max-tokens", str(max_tokens), prompt],
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=str(_MEDGEMMA_DIR),
        env={
            **os.environ,
            "TOKENIZERS_PARALLELISM": "false",
            "MEDGEMMA_CPU_DTYPE": os.getenv("MEDGEMMA_CPU_DTYPE", "bfloat16"),
        },
    )

    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "MedGemma failed").strip()
        raise RuntimeError(err[:2000])

    raw_out = (proc.stdout or "").strip()
    structured = _parse_json_from_response(raw_out)

    return {
        "structured_features": structured,
        "raw_medgemma_output": raw_out[:4000],
        "model": os.getenv("MEDGEMMA_MODEL_ID", "google/medgemma-4b-it"),
        "extraction_mode": "structured_json",
    }
