# Clinical pipeline — Diabetes risk chain

Strict order (no step can be skipped or run independently):

```
OCR
  ↓
MedGemma (structured JSON extraction — NOT free-text summary)
  ↓
Feature Validation
  ↓
Feature Mapping & Normalization
  ↓
Prediabetes Risk Model
  ↓
Diabetes Complications Model
  ↓
SHAP Explanation
  ↓
Risk Progression Forecast
```

## Endpoints

### `POST /ocr`
- Input: `file` (image/PDF)
- Output: `{ "ocr_id", "extracted_text" }`

### `POST /medgemma`
- Input: `{ "ocr_id" }` only
- MedGemma reads OCR text and returns **structured clinical JSON** matching `models/feature_registry.json`
- Output: `{ "medgemma_id", "ocr_id", "structured_features", "extraction_mode": "structured_json" }`

### `POST /predict`
- Input: `{ "medgemma_id" }` only
- Runs: validation → mapping → all models → SHAP → progression
- Output: `{ "medgemma_id", "ocr_id", "inference": { ... } }`

### `POST /pipeline/run`
- Single call for UI/n8n — runs entire chain on server

## Integrating your models

1. Place artifacts in `backend/models/artifacts/`:
   - `prediabetes.pkl`
   - `complications.pkl`
   - `progression.pkl`

   Or set env vars: `PREDIABETES_MODEL_PATH`, `COMPLICATIONS_MODEL_PATH`, `PROGRESSION_MODEL_PATH`

2. Update `backend/models/feature_registry.json`:
   - Field names under `medgemma_output_schema`
   - `model_inputs` lists for each model (must match your training features)

3. Replace placeholder logic in `backend/diabetes_models.py` with your loaders (joblib/onnx/sklearn).

4. Implement real SHAP in `run_shap_explanation()` when models are loaded.

## MedGemma rules

- Prompt asks for **JSON only** (no markdown, no narrative summary)
- Invalid JSON → error (no inference)
- OCR lab values can enrich null fields via `feature_mapping.enrich_from_ocr()`

## Legacy

- `POST /ocr/scan` — AI Assistant (DeepSeek), not this pipeline
- `medgemma/run_medgemma.py` — subprocess engine only; production uses API
