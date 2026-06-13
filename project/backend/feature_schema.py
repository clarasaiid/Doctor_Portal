"""Load feature registry and build MedGemma JSON extraction prompt."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

_REGISTRY_PATH = Path(__file__).parent / "models" / "feature_registry.json"


def load_feature_registry() -> dict[str, Any]:
    with open(_REGISTRY_PATH, encoding="utf-8") as f:
        return json.load(f)


def build_medgemma_json_prompt(extracted_text: str) -> str:
    """Prompt MedGemma to return ONLY valid JSON matching the feature schema."""
    registry = load_feature_registry()
    schema = registry.get("medgemma_output_schema", {})
    schema_str = json.dumps(schema, indent=2)

    return (
        "You are a clinical data extraction engine. Read the OCR lab report text below.\n"
        "Return ONLY a single valid JSON object (no markdown, no explanation) matching "
        "this exact schema structure and field names:\n\n"
        f"{schema_str}\n\n"
        "Rules:\n"
        "- Use null for values not found in the OCR text. Do NOT guess.\n"
        "- Numeric fields must be numbers (not strings).\n"
        "- Boolean fields must be true/false or null.\n"
        "- sex/smoking_status/physical_activity_level must use allowed enum values or null.\n"
        "- Populate extraction_meta.missing_fields with every null required clinical field.\n"
        "- Populate extraction_meta.confidence_notes with brief OCR ambiguity notes.\n"
        "- Set extraction_meta.data_quality to high/medium/low.\n\n"
        "OCR TEXT:\n"
        f"{extracted_text[:12000]}"
    )


def flatten_feature_paths(schema: dict, prefix: str = "") -> dict[str, dict]:
    """Map dotted paths (e.g. glycemic.hba1c_percent) -> field spec."""
    out: dict[str, dict] = {}
    for key, val in schema.items():
        path = f"{prefix}.{key}" if prefix else key
        if isinstance(val, dict) and "type" in val:
            out[path] = val
        elif isinstance(val, dict):
            out.update(flatten_feature_paths(val, path))
    return out
