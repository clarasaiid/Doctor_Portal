"""Validate MedGemma structured JSON against feature registry."""
from __future__ import annotations

from typing import Any

from feature_schema import flatten_feature_paths, load_feature_registry


def _get_nested(data: dict, path: str) -> Any:
    cur: Any = data
    for part in path.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
    return cur


def _is_empty(val: Any) -> bool:
    return val is None or val == "" or val == "unknown"


def validate_structured_features(raw: dict[str, Any]) -> dict[str, Any]:
    registry = load_feature_registry()
    schema = registry.get("medgemma_output_schema", {})
    flat = flatten_feature_paths(schema)

    errors: list[str] = []
    warnings: list[str] = []
    present: list[str] = []
    missing_by_model: dict[str, list[str]] = {
        "prediabetes": [],
        "complications": [],
        "progression": [],
    }

    model_inputs = registry.get("model_inputs", {})

    for path, spec in flat.items():
        if path.startswith("extraction_meta"):
            continue
        val = _get_nested(raw, path)
        field_name = path.split(".")[-1]
        required_for = spec.get("required_for") or []

        if _is_empty(val):
            for model in required_for:
                if model in missing_by_model:
                    missing_by_model[model].append(path)
            if required_for:
                warnings.append(f"Missing required field: {path}")
            continue

        present.append(path)
        ftype = spec.get("type")
        if ftype == "number" and not isinstance(val, (int, float)):
            errors.append(f"{path} must be numeric, got {type(val).__name__}")
        if ftype == "boolean" and not isinstance(val, bool):
            errors.append(f"{path} must be boolean, got {type(val).__name__}")
        if ftype == "string" and spec.get("enum") and val not in spec["enum"]:
            errors.append(f"{path} must be one of {spec['enum']}, got {val!r}")

    # Require at least some clinical signal to proceed
    total_present = len(present)
    if total_present == 0:
        errors.append("No clinical features extracted from OCR text.")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "present_fields": present,
        "missing_by_model": missing_by_model,
        "parsed_features": raw,
    }


def _resolve_path(data: dict, field_name: str) -> str:
    """Find dotted path for a short field name in nested JSON."""
    registry = load_feature_registry()
    flat = flatten_feature_paths(registry.get("medgemma_output_schema", {}))
    for path in flat:
        if path.endswith(f".{field_name}") or path == field_name:
            return path
    return field_name
