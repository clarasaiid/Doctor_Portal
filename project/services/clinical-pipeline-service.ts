import { getApiBaseUrl } from '@/services/api';

export interface OcrExtractResult {
  ocr_id: string;
  extracted_text: string;
}

export interface MedgemmaResult {
  medgemma_id: string;
  ocr_id: string;
  structured_features: Record<string, unknown>;
  extraction_mode: string;
}

export interface InferenceResult {
  status: string;
  feature_validation?: Record<string, unknown>;
  mapped_features?: Record<string, unknown>;
  prediabetes_risk?: Record<string, unknown>;
  complications_risk?: Record<string, unknown>;
  shap_explanation?: Record<string, unknown>;
  progression_forecast?: Record<string, unknown>;
  errors?: string[];
}

export interface PredictResult {
  medgemma_id: string;
  ocr_id?: string;
  inference: InferenceResult;
}

export interface FullPipelineResult {
  ocr_id: string;
  extracted_text: string;
  medgemma_id: string;
  structured_features: Record<string, unknown>;
  feature_validation?: Record<string, unknown>;
  mapped_features?: Record<string, unknown>;
  prediabetes_risk?: Record<string, unknown>;
  complications_risk?: Record<string, unknown>;
  shap_explanation?: Record<string, unknown>;
  progression_forecast?: Record<string, unknown>;
  inference_status?: string;
  pipeline: string[];
  saved_extraction_id?: string;
}

async function buildFormData(
  fileUri: string,
  filename?: string,
  patientId?: string
): Promise<FormData> {
  const formData = new FormData();
  const name = filename || fileUri.split('/').pop() || 'report.jpg';
  const mime = name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';

  if (fileUri.startsWith('blob:')) {
    const response = await fetch(fileUri);
    const blob = await response.blob();
    formData.append('file', blob, name);
  } else {
    formData.append('file', { uri: fileUri, name, type: mime } as unknown as Blob);
  }
  if (patientId) formData.append('patient_id', patientId);
  return formData;
}

export async function runOcrExtract(fileUri: string, filename?: string): Promise<OcrExtractResult> {
  const formData = await buildFormData(fileUri, filename);
  const res = await fetch(`${getApiBaseUrl()}/ocr`, { method: 'POST', body: formData });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `OCR failed (${res.status})`);
  }
  return res.json();
}

export async function runMedgemma(ocrId: string): Promise<MedgemmaResult> {
  const res = await fetch(`${getApiBaseUrl()}/medgemma`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ocr_id: ocrId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `MedGemma failed (${res.status})`);
  }
  return res.json();
}

export async function runPredict(medgemmaId: string): Promise<PredictResult> {
  const res = await fetch(`${getApiBaseUrl()}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ medgemma_id: medgemmaId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Predict failed (${res.status})`);
  }
  return res.json();
}

export async function runFullClinicalPipeline(
  fileUri: string,
  patientId?: string,
  filename?: string
): Promise<FullPipelineResult> {
  const formData = await buildFormData(fileUri, filename, patientId);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 900_000);
  try {
    const res = await fetch(`${getApiBaseUrl()}/pipeline/run`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Pipeline failed (${res.status})`);
    }
    return res.json();
  } catch (e: unknown) {
    const name = e instanceof Error ? e.name : '';
    const msg = e instanceof Error ? e.message : String(e);
    if (name === 'AbortError' || /aborted/i.test(msg)) {
      throw new Error(
        'Request was cancelled or timed out. Keep this tab open, wait 1–3 minutes for OCR, ' +
          'and ensure Paddle OCR (port 8001) stays running. Do not refresh during Analyze report.'
      );
    }
    if (/failed to fetch|network|load failed/i.test(msg)) {
      throw new Error(
        'Cannot reach the backend or OCR crashed mid-scan. Check http://127.0.0.1:8002/health/ocr ' +
          'shows "connected", then retry.'
      );
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
