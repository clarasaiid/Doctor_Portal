"""Placeholder diabetes ML models — replace when user provides trained artifacts."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

_MODELS_DIR = Path(__file__).parent / "models" / "artifacts"


def _model_path(name: str) -> Path | None:
    env = os.getenv(f"{name.upper()}_MODEL_PATH", "").strip()
    if env:
        p = Path(env)
        return p if p.exists() else None
    for ext in (".pkl", ".joblib", ".onnx", ".pt"):
        candidate = _MODELS_DIR / f"{name}{ext}"
        if candidate.exists():
            return candidate
    return None


def run_prediabetes_model(features: dict[str, Any]) -> dict[str, Any]:
    """
    Prediabetes risk model.
    TODO: load user model from PREDIABETES_MODEL_PATH or models/artifacts/prediabetes.pkl
    """
    path = _model_path("prediabetes")
    hba1c = features.get("hba1c_percent")
    fpg = features.get("fasting_glucose_mg_dl")
    score = 0.35
    if hba1c and hba1c >= 5.7:
        score = 0.72
    elif fpg and fpg >= 100:
        score = 0.65
    return {
        "model": "prediabetes",
        "artifact_loaded": path is not None,
        "artifact_path": str(path) if path else None,
        "risk_probability": round(score, 3),
        "risk_category": "high" if score >= 0.7 else "moderate" if score >= 0.45 else "low",
        "inputs_used": {k: v for k, v in features.items() if v is not None},
        "status": "placeholder" if path is None else "ready_for_user_model",
    }


def run_complications_model(features: dict[str, Any]) -> dict[str, Any]:
    """
    Diabetes complications risk model.
    TODO: load user model from COMPLICATIONS_MODEL_PATH
    """
    path = _model_path("complications")
    hba1c = features.get("hba1c_percent") or 0
    egfr = features.get("egfr_ml_min") or 90
    complications = {
        "nephropathy_risk": round(min(0.95, max(0.1, (hba1c - 6) * 0.08 + (90 - egfr) * 0.005)), 3),
        "retinopathy_risk": round(min(0.95, max(0.1, (hba1c - 6) * 0.07)), 3),
        "neuropathy_risk": round(min(0.95, max(0.1, (hba1c - 6) * 0.06)), 3),
    }
    return {
        "model": "complications",
        "artifact_loaded": path is not None,
        "artifact_path": str(path) if path else None,
        "complications": complications,
        "overall_risk_score": round(sum(complications.values()) / 3, 3),
        "inputs_used": {k: v for k, v in features.items() if v is not None},
        "status": "placeholder" if path is None else "ready_for_user_model",
    }


def run_shap_explanation(
    model_name: str,
    features: dict[str, Any],
    prediction: dict[str, Any],
) -> dict[str, Any]:
    """
    SHAP feature importance for the given model prediction.
    TODO: replace with real SHAP when user models are loaded.
    """
    path = _model_path("shap") or _model_path(model_name)
    contributions = []
    for k, v in features.items():
        if v is None:
            continue
        contributions.append({"feature": k, "shap_value": round(float(v) * 0.001, 4), "value": v})
    contributions.sort(key=lambda x: abs(x["shap_value"]), reverse=True)
    return {
        "model": model_name,
        "artifact_loaded": path is not None,
        "top_features": contributions[:8],
        "status": "placeholder" if path is None else "ready_for_user_model",
    }


def run_progression_forecast(
    features: dict[str, Any],
    prediabetes: dict[str, Any],
    complications: dict[str, Any],
) -> dict[str, Any]:
    """
    Risk progression forecast over time.
    TODO: load user model from PROGRESSION_MODEL_PATH
    """
    path = _model_path("progression")
    base = prediabetes.get("risk_probability", 0.4)
    comp = complications.get("overall_risk_score", 0.3)
    months = [6, 12, 24, 36]
    forecast = []
    for m in months:
        drift = base + (comp * 0.05) * (m / 12)
        forecast.append({"months_ahead": m, "projected_risk": round(min(0.99, drift), 3)})
    return {
        "model": "progression",
        "artifact_loaded": path is not None,
        "artifact_path": str(path) if path else None,
        "forecast": forecast,
        "inputs_used": {k: v for k, v in features.items() if v is not None},
        "status": "placeholder" if path is None else "ready_for_user_model",
    }
