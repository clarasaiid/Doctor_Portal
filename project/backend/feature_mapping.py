"""Normalize and map validated features to each model's input vector."""
from __future__ import annotations

from typing import Any

from feature_schema import load_feature_registry
from feature_validation import _get_nested, _resolve_path


def _normalize_value(field_name: str, val: Any, rules: dict) -> tuple[Any, str | None]:
    if val is None:
        return None, None
    rule = rules.get(field_name)
    if not rule or not isinstance(val, (int, float)):
        return val, None
    lo, hi = rule.get("min"), rule.get("max")
    original = val
    if rule.get("clip") and lo is not None and hi is not None:
        clipped = max(lo, min(hi, float(val)))
        note = None if clipped == original else f"{field_name} clipped {original}->{clipped}"
        return clipped, note
    return val, None


def enrich_from_ocr(structured: dict[str, Any], ocr_meta: dict | None) -> dict[str, Any]:
    """Merge numeric labs from Paddle OCR when MedGemma left fields null."""
    if not ocr_meta:
        return structured

    tests = ocr_meta.get("general_tests") or []
    field_map = {
        "hba1c": ("glycemic", "hba1c_percent"),
        "glycated": ("glycemic", "hba1c_percent"),
        "a1c": ("glycemic", "hba1c_percent"),
        "fasting glucose": ("glycemic", "fasting_glucose_mg_dl"),
        "fbs": ("glycemic", "fasting_glucose_mg_dl"),
        "glucose": ("glycemic", "fasting_glucose_mg_dl"),
        "hemoglobin": ("hematology", "hemoglobin_g_dl"),
        "creatinine": ("renal", "creatinine_mg_dl"),
        "wbc": ("hematology", "wbc_k_ul"),
        "cholesterol": ("lipids", "total_cholesterol_mg_dl"),
        "ldl": ("lipids", "ldl_mg_dl"),
        "hdl": ("lipids", "hdl_mg_dl"),
        "triglyceride": ("lipids", "triglycerides_mg_dl"),
    }

    for test in tests:
        if not isinstance(test, dict):
            continue
        name = (test.get("name") or "").lower()
        try:
            num = float(test.get("value"))
        except (TypeError, ValueError):
            continue
        for key, (section, field) in field_map.items():
            if key not in name:
                continue
            block = structured.setdefault(section, {})
            if block.get(field) is None:
                block[field] = num
    return structured


def map_features_for_models(
    structured: dict[str, Any],
    validation: dict[str, Any],
) -> dict[str, Any]:
    registry = load_feature_registry()
    model_inputs = registry.get("model_inputs", {})
    norm_rules = registry.get("normalization", {})
    normalization_log: list[str] = []

    mapped: dict[str, dict[str, Any]] = {}
    for model_name, field_list in model_inputs.items():
        row: dict[str, Any] = {}
        for field_name in field_list:
            path = _resolve_path(structured, field_name)
            val = _get_nested(structured, path)
            norm_val, note = _normalize_value(field_name, val, norm_rules)
            row[field_name] = norm_val
            if note:
                normalization_log.append(note)
        mapped[model_name] = row

    return {
        "mapped_features": mapped,
        "normalization_log": normalization_log,
        "validation_summary": {
            "valid": validation.get("valid"),
            "warning_count": len(validation.get("warnings") or []),
            "missing_by_model": validation.get("missing_by_model"),
        },
    }
