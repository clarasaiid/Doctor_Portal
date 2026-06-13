import type { MedicalReportExtraction, MedicalReportTestLine } from '@/types/medical';

export interface ParsedPatientIdentifiers {
  name?: string;
  accession?: string;
  mrn?: string;
  patientId?: string;
  age?: string;
  gender?: string;
}

export function parsePatientIdentifiers(r: MedicalReportExtraction): ParsedPatientIdentifiers {
  const sj = (r.structuredJson || {}) as Record<string, unknown>;
  const structured = (sj.structured || sj) as Record<string, unknown>;
  const patient = (structured.patient || {}) as Record<string, unknown>;
  const rawName = String(r.patientNameExtracted || patient.name || '').trim();
  const badName = /patient name not found|review date|referring doctor|complete blood|\(cbc\)/i.test(rawName);
  const out: ParsedPatientIdentifiers = {};
  if (rawName && !badName) out.name = rawName;
  const acc = patient.accession_number ?? sj.accession_number;
  const mrn = patient.mrn ?? sj.mrn;
  const pid = patient.id ?? sj.patient_id;
  if (acc) out.accession = String(acc);
  if (mrn) out.mrn = String(mrn);
  if (pid && pid !== acc && pid !== mrn) out.patientId = String(pid);
  const age = patient.age ?? sj.patient_age;
  const gender = patient.gender ?? sj.patient_gender;
  if (age) out.age = String(age);
  if (gender) out.gender = String(gender);
  return out;
}

export function formatOcrPatientHeader(r: MedicalReportExtraction): string | null {
  const p = parsePatientIdentifiers(r);
  const lines: string[] = [];
  if (p.name) lines.push(`Name: ${p.name}`);
  if (p.accession) lines.push(`Accession: ${p.accession}`);
  if (p.mrn) lines.push(`MRN: ${p.mrn}`);
  if (p.patientId) lines.push(`ID: ${p.patientId}`);
  if (p.age || p.gender) lines.push([p.age, p.gender].filter(Boolean).join(' · '));
  return lines.length ? lines.join('  |  ') : null;
}

export function ocrReportDisplayTitle(r: MedicalReportExtraction): string {
  const header = formatOcrPatientHeader(r);
  if (header) {
    const namePart = header.split('|')[0]?.trim();
    if (namePart?.startsWith('Name:')) {
      return namePart.replace(/^Name:\s*/i, '').trim();
    }
    if (header.startsWith('Accession:')) {
      return `Lab report · ${header.split('|')[0]?.trim()}`;
    }
  }
  if (r.facilityName) return r.facilityName;
  if (r.reportDate) return `Lab report · ${r.reportDate}`;
  return 'Lab report (OCR)';
}

export function riskLevelColor(category?: string | null, probability?: number | null): string {
  const cat = (category || '').toLowerCase();
  if (cat === 'high' || (probability != null && probability >= 0.7)) return '#dc2626';
  if (cat === 'moderate' || (probability != null && probability >= 0.45)) return '#ea580c';
  return '#16a34a';
}

export function riskBarColor(probability: number): string {
  if (probability >= 0.7) return '#dc2626';
  if (probability >= 0.45) return '#ea580c';
  return '#16a34a';
}

export function formatClinicalLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\./g, ' · ')
    .replace(/\bmg dl\b/gi, 'mg/dL')
    .replace(/\bpercent\b/gi, '%')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function flattenClinicalFeatures(
  obj: Record<string, unknown> | undefined | null,
  prefix = ''
): { label: string; value: string }[] {
  if (!obj || typeof obj !== 'object') return [];
  const rows: { label: string; value: string }[] = [];
  for (const [key, val] of Object.entries(obj)) {
    if (key === 'extraction_meta') continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (val == null || val === '') continue;
    if (typeof val === 'object' && !Array.isArray(val)) {
      rows.push(...flattenClinicalFeatures(val as Record<string, unknown>, path));
      continue;
    }
    if (Array.isArray(val)) {
      if (val.length === 0) continue;
      rows.push({ label: formatClinicalLabel(path), value: val.map(String).join(', ') });
      continue;
    }
    rows.push({ label: formatClinicalLabel(path), value: String(val) });
  }
  return rows;
}

export function getComplicationScores(
  complications: Record<string, unknown> | undefined
): { label: string; value: number }[] {
  if (!complications) return [];
  const nested = complications.complications as Record<string, unknown> | undefined;
  const source = nested && typeof nested === 'object' ? nested : complications;
  return Object.entries(source)
    .filter(([k, v]) => k.endsWith('_risk') && typeof v === 'number')
    .map(([k, v]) => ({
      label: formatClinicalLabel(k.replace(/_risk$/, '')),
      value: v as number,
    }));
}

export function getProgressionPoints(
  forecast: Record<string, unknown> | undefined
): { months: number; risk: number }[] {
  if (!forecast) return [];
  const list = forecast.forecast as Array<{ months_ahead?: number; projected_risk?: number }> | undefined;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => p.months_ahead != null && p.projected_risk != null)
    .map((p) => ({ months: p.months_ahead as number, risk: p.projected_risk as number }));
}

export function testLineStatusColor(flag?: string | null): string {
  const f = (flag || '').toUpperCase();
  if (f.includes('CRIT') || f === 'HH' || f === 'LL') return '#dc2626';
  if (f === 'H' || f === 'HIGH' || f === 'L' || f === 'LOW') return '#ea580c';
  return '#334155';
}

export interface ModelInputRow {
  label: string;
  value: string;
}

export interface PrediabetesModelResult {
  model?: string;
  status?: string;
  riskCategory?: string;
  riskProbability?: number;
  inputsUsed: ModelInputRow[];
}

export interface ComplicationsModelResult {
  model?: string;
  status?: string;
  overallScore?: number;
  complications: { label: string; value: number }[];
  inputsUsed: ModelInputRow[];
}

export interface ShapModelBlock {
  model?: string;
  topFeatures: { feature: string; shapValue: number; value: unknown }[];
}

/** Merge inference fields from API top-level + structuredJson (saved reports). */
export function getReportInferenceData(r: MedicalReportExtraction) {
  const sj = (r.structuredJson || {}) as Record<string, unknown>;
  const nested = (sj.structured || {}) as Record<string, unknown>;
  return {
    prediabetes_risk: (r.prediabetes_risk ?? sj.prediabetes_risk ?? nested.prediabetes_risk) as
      | Record<string, unknown>
      | undefined,
    complications_risk: (r.complications_risk ?? sj.complications_risk ?? nested.complications_risk) as
      | Record<string, unknown>
      | undefined,
    shap_explanation: (r.shap_explanation ?? sj.shap_explanation ?? nested.shap_explanation) as
      | Record<string, unknown>
      | undefined,
    progression_forecast: (r.progression_forecast ??
      sj.progression_forecast ??
      nested.progression_forecast) as Record<string, unknown> | undefined,
    structured_features: (r.structured_features ??
      sj.clinical_features ??
      nested.clinical_features) as Record<string, unknown> | undefined,
    inference_status: (sj.inference_status as string | undefined) ?? undefined,
  };
}

function inputsToRows(inputs?: Record<string, unknown>): ModelInputRow[] {
  if (!inputs || typeof inputs !== 'object') return [];
  return Object.entries(inputs)
    .filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => ({ label: formatClinicalLabel(k), value: String(v) }));
}

export function extractPrediabetesModelResult(
  raw?: Record<string, unknown>
): PrediabetesModelResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const inputsUsed = inputsToRows(raw.inputs_used as Record<string, unknown> | undefined);
  const hasPrediction = raw.risk_category != null || raw.risk_probability != null;
  if (!hasPrediction && inputsUsed.length === 0) return null;
  return {
    model: (raw.model as string) || 'prediabetes',
    status: raw.status as string | undefined,
    riskCategory: raw.risk_category as string | undefined,
    riskProbability: raw.risk_probability as number | undefined,
    inputsUsed,
  };
}

export function extractComplicationsModelResult(
  raw?: Record<string, unknown>
): ComplicationsModelResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const complications = getComplicationScores(raw);
  const inputsUsed = inputsToRows(raw.inputs_used as Record<string, unknown> | undefined);
  const overallScore =
    typeof raw.overall_risk_score === 'number' ? (raw.overall_risk_score as number) : undefined;
  if (complications.length === 0 && overallScore == null && inputsUsed.length === 0) return null;
  return {
    model: (raw.model as string) || 'complications',
    status: raw.status as string | undefined,
    overallScore,
    complications,
    inputsUsed,
  };
}

export function extractShapBlocks(raw?: Record<string, unknown>): ShapModelBlock[] {
  if (!raw || typeof raw !== 'object') return [];
  const blocks: ShapModelBlock[] = [];
  for (const key of ['prediabetes', 'complications']) {
    const block = raw[key] as Record<string, unknown> | undefined;
    if (!block || typeof block !== 'object') continue;
    const top = block.top_features as Array<{ feature?: string; shap_value?: number; value?: unknown }> | undefined;
    if (!Array.isArray(top) || top.length === 0) continue;
    blocks.push({
      model: key,
      topFeatures: top
        .filter((f) => f.feature)
        .map((f) => ({
          feature: formatClinicalLabel(String(f.feature)),
          shapValue: Number(f.shap_value) || 0,
          value: f.value,
        })),
    });
  }
  return blocks;
}

export function ocrReportRiskSnippet(r: MedicalReportExtraction): string | null {
  const pred = extractPrediabetesModelResult(getReportInferenceData(r).prediabetes_risk);
  if (!pred?.riskCategory) return null;
  const pct = pred.riskProbability != null ? ` · ${Math.round(pred.riskProbability * 100)}%` : '';
  return `Prediabetes ${pred.riskCategory}${pct}`;
}

export function ocrReportComplicationsSnippet(r: MedicalReportExtraction): string | null {
  const comp = extractComplicationsModelResult(getReportInferenceData(r).complications_risk);
  if (!comp) return null;
  if (comp.overallScore != null) {
    return `Complications overall · ${Math.round(comp.overallScore * 100)}%`;
  }
  if (comp.complications.length > 0) {
    const top = comp.complications.reduce((a, b) => (a.value >= b.value ? a : b));
    return `Complications · ${top.label} ${Math.round(top.value * 100)}%`;
  }
  return null;
}

export function abnormalTestCount(lines: MedicalReportTestLine[]): number {
  return lines.filter((l) => {
    const f = (l.statusFlag || '').toUpperCase();
    return f && f !== 'NORMAL' && f !== 'N';
  }).length;
}
