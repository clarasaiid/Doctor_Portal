"""
Diabetes inference chain — ONLY from validated + mapped MedGemma features.
OCR → MedGemma (JSON) → Validation → Mapping → Models → SHAP → Progression
"""
from __future__ import annotations

from typing import Any

from diabetes_models import (
    run_complications_model,
    run_prediabetes_model,
    run_progression_forecast,
    run_shap_explanation,
)
from feature_mapping import enrich_from_ocr, map_features_for_models
from feature_validation import validate_structured_features


def run_inference_pipeline(medgemma_payload: dict[str, Any]) -> dict[str, Any]:
    """
    Full post-MedGemma chain. Requires structured_features from MedGemma step.
    """
    structured = medgemma_payload.get("structured_features")
    if not structured or not isinstance(structured, dict):
        raise ValueError(
            "MedGemma output missing structured_features JSON. "
            "Free-text summaries are not accepted for inference."
        )

    ocr_meta = medgemma_payload.get("ocr_meta") or {}
    structured = enrich_from_ocr(structured, ocr_meta)

    validation = validate_structured_features(structured)
    if not validation["valid"]:
        return {
            "status": "validation_failed",
            "feature_validation": validation,
            "mapped_features": None,
            "prediabetes_risk": None,
            "complications_risk": None,
            "shap_explanation": None,
            "progression_forecast": None,
            "errors": validation["errors"],
        }

    mapping = map_features_for_models(structured, validation)
    mapped = mapping["mapped_features"]

    prediabetes = run_prediabetes_model(mapped["prediabetes"])
    complications = run_complications_model(mapped["complications"])
    shap_pred = run_shap_explanation("prediabetes", mapped["prediabetes"], prediabetes)
    shap_comp = run_shap_explanation("complications", mapped["complications"], complications)
    progression = run_progression_forecast(
        mapped["progression"], prediabetes, complications
    )

    return {
        "status": "ok",
        "feature_validation": validation,
        "mapped_features": mapping,
        "prediabetes_risk": prediabetes,
        "complications_risk": complications,
        "shap_explanation": {
            "prediabetes": shap_pred,
            "complications": shap_comp,
        },
        "progression_forecast": progression,
        "pipeline_steps": [
            "structured_json_extraction",
            "feature_validation",
            "feature_mapping",
            "prediabetes_risk_model",
            "complications_model",
            "shap_explanation",
            "risk_progression_forecast",
        ],
    }
