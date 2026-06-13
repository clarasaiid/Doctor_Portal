"""
Strict sequential pipeline:

OCR → MedGemma (structured JSON) → Feature Validation → Feature Mapping
  → Prediabetes Model → Complications Model → SHAP → Progression Forecast
"""
from __future__ import annotations

import logging
import os
import re
from typing import Any, Optional

from feature_mapping import enrich_from_ocr
from paddle_ocr_service import PaddleOCRService
import pipeline_store
from medgemma_service import extract_structured_features_from_ocr
from predict_service import run_inference_pipeline

logger = logging.getLogger(__name__)


def extract_text_from_file(
    file_bytes: bytes,
    filename: str = "upload",
    content_type: str = "application/octet-stream",
) -> tuple[str, Optional[dict]]:
    """Step 1: OCR only — returns plain extracted text + meta for enrichment."""
    ocr_result = PaddleOCRService.scan_image(
        file_bytes, filename=filename, content_type=content_type
    )
    if not ocr_result:
        raise RuntimeError(
            "OCR failed: cannot reach Paddle OCR on port 8001, or the OCR process "
            "crashed during scan. Restart OCR in a terminal and keep it open, then retry."
        )
    if ocr_result.get("error"):
        raise RuntimeError(f"OCR failed: {ocr_result.get('error')}")

    lines = ocr_result.get("ocr_lines") or []
    extracted = "\n".join(str(l) for l in lines if l).strip()
    if not extracted:
        extracted = (ocr_result.get("raw_text") or "").strip()

    if len(extracted) < 10:
        raise RuntimeError("OCR produced insufficient text.")

    meta = {
        "patient_name": ocr_result.get("patient_name"),
        "patient_age": ocr_result.get("patient_age"),
        "patient_gender": ocr_result.get("patient_gender"),
        "accession_number": ocr_result.get("accession_number"),
        "mrn": ocr_result.get("mrn"),
        "visit_number": ocr_result.get("visit_number"),
        "test_count": len(ocr_result.get("general_tests") or []),
        "source_filename": filename,
        "general_tests": ocr_result.get("general_tests") or [],
        "differential_counts": ocr_result.get("differential_counts") or [],
    }
    return extracted, meta


def build_structured_from_ocr_meta(meta: dict | None) -> dict[str, Any]:
    """Build minimal clinical JSON from Paddle OCR lab rows when MedGemma is slow/unavailable."""
    structured: dict[str, Any] = {
        "patient_demographics": {
            "age_years": None,
            "sex": None,
            "weight_kg": None,
            "height_cm": None,
            "bmi": None,
        },
        "glycemic": {
            "fasting_glucose_mg_dl": None,
            "hba1c_percent": None,
            "random_glucose_mg_dl": None,
            "ogtt_2h_glucose_mg_dl": None,
        },
        "lipids": {
            "total_cholesterol_mg_dl": None,
            "ldl_mg_dl": None,
            "hdl_mg_dl": None,
            "triglycerides_mg_dl": None,
        },
        "renal": {
            "creatinine_mg_dl": None,
            "egfr_ml_min": None,
            "uacr_mg_g": None,
        },
        "blood_pressure": {"systolic_mmhg": None, "diastolic_mmhg": None},
        "lifestyle_and_history": {
            "smoking_status": None,
            "family_history_diabetes": None,
            "physical_activity_level": None,
            "diabetes_duration_years": None,
            "on_metformin": None,
            "on_insulin": None,
        },
        "hematology": {"hemoglobin_g_dl": None, "wbc_k_ul": None},
        "extraction_meta": {
            "missing_fields": [],
            "confidence_notes": ["Filled from OCR lab rows only (MedGemma skipped or unavailable)"],
            "data_quality": "low",
        },
    }
    if not meta:
        return structured

    age_raw = meta.get("patient_age")
    if isinstance(age_raw, str):
        m = re.search(r"(\d+)", age_raw)
        if m:
            structured["patient_demographics"]["age_years"] = int(m.group(1))
    elif isinstance(age_raw, (int, float)):
        structured["patient_demographics"]["age_years"] = int(age_raw)

    gender = (meta.get("patient_gender") or "").strip().lower()
    if gender in ("male", "m"):
        structured["patient_demographics"]["sex"] = "male"
    elif gender in ("female", "f"):
        structured["patient_demographics"]["sex"] = "female"

    structured = enrich_from_ocr(structured, meta)
    return structured


def run_medgemma_step(ocr_id: str) -> dict:
    """Step 2: MedGemma structured JSON extraction — requires valid ocr_id."""
    ocr_rec = pipeline_store.get_ocr_record(ocr_id)
    if not ocr_rec:
        raise ValueError(
            "Invalid or expired ocr_id. Run POST /ocr first; MedGemma cannot run without OCR."
        )

    extracted_text = ocr_rec["extracted_text"]
    ocr_meta = ocr_rec.get("meta") or {}
    skip_medgemma = os.getenv("SKIP_MEDGEMMA", "").strip().lower() in ("1", "true", "yes")
    extraction_mode = "structured_json"
    mg: dict[str, Any]

    if skip_medgemma:
        mg = {
            "structured_features": build_structured_from_ocr_meta(ocr_meta),
            "raw_medgemma_output": None,
            "extraction_mode": "ocr_lab_fallback",
        }
        extraction_mode = "ocr_lab_fallback"
    else:
        try:
            mg = extract_structured_features_from_ocr(extracted_text)
        except Exception as exc:
            logger.warning("MedGemma failed, using OCR lab fallback: %s", exc)
            mg = {
                "structured_features": build_structured_from_ocr_meta(ocr_meta),
                "raw_medgemma_output": str(exc)[:500],
                "extraction_mode": "ocr_lab_fallback",
            }
            extraction_mode = "ocr_lab_fallback"

    medgemma_id = pipeline_store.create_medgemma_record(
        ocr_id=ocr_id,
        structured_features=mg["structured_features"],
        raw_output=mg.get("raw_medgemma_output"),
        ocr_meta=ocr_meta,
        extraction_meta=mg,
    )
    return {
        "medgemma_id": medgemma_id,
        "ocr_id": ocr_id,
        "structured_features": mg["structured_features"],
        "extraction_mode": extraction_mode,
    }


def run_predict_step(medgemma_id: str) -> dict:
    """Steps 3–8: validation → mapping → models → SHAP → progression."""
    mg_rec = pipeline_store.get_medgemma_record(medgemma_id)
    if not mg_rec:
        raise ValueError(
            "Invalid or expired medgemma_id. Run POST /medgemma after POST /ocr."
        )

    inference = run_inference_pipeline(mg_rec)
    return {
        "medgemma_id": medgemma_id,
        "ocr_id": mg_rec.get("ocr_id"),
        "inference": inference,
    }


def run_full_pipeline(
    file_bytes: bytes,
    filename: str = "upload",
    content_type: str = "application/octet-stream",
) -> dict:
    """Full chain in strict order."""
    extracted, meta = extract_text_from_file(file_bytes, filename, content_type)
    ocr_id = pipeline_store.create_ocr_record(extracted, meta)

    medgemma_out = run_medgemma_step(ocr_id)
    predict_out = run_predict_step(medgemma_out["medgemma_id"])
    inference = predict_out["inference"]

    pipeline_steps = ["ocr"]
    if medgemma_out.get("extraction_mode") == "ocr_lab_fallback":
        pipeline_steps.append("ocr_lab_fallback")
    else:
        pipeline_steps.append("medgemma_structured_json")
    pipeline_steps.extend(
        [
            "feature_validation",
            "feature_mapping",
            "prediabetes_risk_model",
            "complications_model",
            "shap_explanation",
            "risk_progression_forecast",
        ]
    )

    return {
        "ocr_id": ocr_id,
        "extracted_text": extracted,
        "medgemma_id": medgemma_out["medgemma_id"],
        "structured_features": medgemma_out["structured_features"],
        "feature_validation": inference.get("feature_validation"),
        "mapped_features": inference.get("mapped_features"),
        "prediabetes_risk": inference.get("prediabetes_risk"),
        "complications_risk": inference.get("complications_risk"),
        "shap_explanation": inference.get("shap_explanation"),
        "progression_forecast": inference.get("progression_forecast"),
        "inference_status": inference.get("status"),
        "pipeline": pipeline_steps,
    }


def run_inference_on_stored_extraction(
    extracted_text: str,
    ocr_meta: dict | None = None,
) -> dict:
    """Run MedGemma (with OCR fallback) + models on text already saved from a prior OCR step."""
    text = (extracted_text or "").strip()
    if len(text) < 10:
        raise ValueError("Stored OCR text too short for inference.")
    ocr_id = pipeline_store.create_ocr_record(text, ocr_meta or {})
    medgemma_out = run_medgemma_step(ocr_id)
    predict_out = run_predict_step(medgemma_out["medgemma_id"])
    inference = predict_out["inference"]
    return {
        "ocr_id": ocr_id,
        "medgemma_id": medgemma_out["medgemma_id"],
        "structured_features": medgemma_out["structured_features"],
        "extraction_mode": medgemma_out.get("extraction_mode"),
        "feature_validation": inference.get("feature_validation"),
        "mapped_features": inference.get("mapped_features"),
        "prediabetes_risk": inference.get("prediabetes_risk"),
        "complications_risk": inference.get("complications_risk"),
        "shap_explanation": inference.get("shap_explanation"),
        "progression_forecast": inference.get("progression_forecast"),
        "inference_status": inference.get("status"),
    }
