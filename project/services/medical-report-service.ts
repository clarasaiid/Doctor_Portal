import { getApiBaseUrl } from '@/services/api';
import type { FullPipelineResult } from '@/services/clinical-pipeline-service';
import type { MedicalReportExtraction } from '@/types/medical';

async function buildUploadFormData(
  patientId: string,
  fileUri: string,
  filename?: string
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
  formData.append('patient_id', patientId);
  formData.append('auto_match_patient', 'false');
  return formData;
}

async function postMultipart(
  path: string,
  formData: FormData,
  timeoutMs = 900_000
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${getApiBaseUrl()}${path}`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function mapFetchError(e: unknown, stage: 'ocr' | 'inference'): never {
  const name = e instanceof Error ? e.name : '';
  const msg = e instanceof Error ? e.message : String(e);
  if (name === 'AbortError' || /aborted/i.test(msg)) {
    throw new Error(
      stage === 'ocr'
        ? 'OCR timed out (up to 5 min on first scan). Keep this tab open, ensure Paddle OCR (port 8001) is running, then retry.'
        : 'Risk model step timed out. Your OCR report was saved — open it from history to retry models later.'
    );
  }
  if (/failed to fetch|network|load failed/i.test(msg)) {
    throw new Error(
      'Cannot reach the backend during scan. Check http://127.0.0.1:8002/health/ocr shows "connected", then retry.'
    );
  }
  throw e instanceof Error ? e : new Error(msg);
}

async function extractAndStoreReport(
  patientId: string,
  fileUri: string,
  filename?: string
): Promise<MedicalReportExtraction> {
  try {
    const formData = await buildUploadFormData(patientId, fileUri, filename);
    const res = await postMultipart('/medical-reports/extract-and-store', formData);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `OCR failed (${res.status})`);
    }
    return res.json();
  } catch (e) {
    mapFetchError(e, 'ocr');
  }
}

async function runInferenceOnSavedReport(extractionId: string): Promise<FullPipelineResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 900_000);
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/medical-reports/${encodeURIComponent(extractionId)}/run-inference`,
      { method: 'POST', signal: controller.signal }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Inference failed (${res.status})`);
    }
    return res.json();
  } catch (e) {
    mapFetchError(e, 'inference');
  } finally {
    clearTimeout(timeout);
  }
}

function mergeExtractionWithInference(
  saved: MedicalReportExtraction,
  inference?: FullPipelineResult | null
): MedicalReportExtraction & { pipeline?: string[] } {
  const sj = saved.structuredJson as Record<string, unknown> | null | undefined;
  const block = (sj?.structured ?? sj) as Record<string, unknown> | undefined;

  return {
    ...saved,
    structured_features: (inference?.structured_features || block?.clinical_features) as Record<
      string,
      unknown
    >,
    prediabetes_risk: inference?.prediabetes_risk || block?.prediabetes_risk,
    complications_risk: inference?.complications_risk || block?.complications_risk,
    shap_explanation: inference?.shap_explanation || block?.shap_explanation,
    progression_forecast: inference?.progression_forecast || block?.progression_forecast,
    pipeline: inference?.pipeline || ['ocr', 'extract_and_store'],
  };
}

export type UploadStage = 'ocr' | 'inference' | 'done';

export async function uploadMedicalReportForPatient(
  patientId: string,
  fileUri: string,
  filename?: string,
  onStage?: (stage: UploadStage) => void
): Promise<MedicalReportExtraction & { pipeline?: string[] }> {
  onStage?.('ocr');
  const saved = await extractAndStoreReport(patientId, fileUri, filename);

  onStage?.('inference');
  try {
    const inference = await runInferenceOnSavedReport(saved.id);
    onStage?.('done');
    return mergeExtractionWithInference(saved, inference);
  } catch {
    onStage?.('done');
    return mergeExtractionWithInference(saved, null);
  }
}

export async function listPatientMedicalReports(patientId: string): Promise<MedicalReportExtraction[]> {
  const { apiFetch } = await import('@/services/api');
  return apiFetch<MedicalReportExtraction[]>(
    `/patients/${encodeURIComponent(patientId)}/medical-reports`
  );
}
