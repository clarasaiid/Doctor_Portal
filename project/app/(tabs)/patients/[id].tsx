import { StyleSheet, Text, View, TouchableOpacity, Modal, ScrollView, TextInput, Platform, ActivityIndicator, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, Stack } from 'expo-router';
import { Audio } from 'expo-av';
import Svg, { Polyline, Circle as SvgCircle, G, Text as SvgText, Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import {
  User,
  Phone,
  Pill,
  Plus,
  X,
  Check,
  Circle,
  RotateCcw,
  ChevronRight,
  FileText,
  TrendingUp,
  TrendingDown,
  Mic,
  Pause,
  Square,
  Save,
  Upload,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { labValueHistory, reportTitleToMetrics } from '@/mocks/medical-data';
import drugNames from '@/data/drug-names.json';
import { useUser } from '@/contexts/user-context';
import { useState, useRef, useEffect } from 'react';
import type {
  Patient,
  Visit,
  LabReport,
  Prescription,
  ConsultationStructuredReport,
  ConsultationTranscriptionResult,
  ConsultationReportRecord,
  MedicalReportExtraction,
} from '@/types/medical';
import { apiFetch } from '@/services/api';
import {
  listPatientMedicalReports,
  uploadMedicalReportForPatient,
  type UploadStage,
} from '@/services/medical-report-service';
import { OcrReportDetailPanel } from '@/components/OcrReportDetailPanel';
import {
  formatOcrPatientHeader,
  getReportInferenceData,
  ocrReportComplicationsSnippet,
  ocrReportDisplayTitle,
  ocrReportRiskSnippet,
  riskLevelColor,
} from '@/utils/ocr-report-display';
import type { FullPipelineResult } from '@/services/clinical-pipeline-service';

const EMPTY_CONSULTATION_REPORT: ConsultationStructuredReport = {
  chief_complaint: '',
  symptoms: [],
  duration: '',
  medical_history: [],
  medications: [],
  doctor_notes: '',
  impression: '',
};

type ModalType =
  | 'history'
  | 'meds'
  | 'reports'
  | 'visits'
  | 'prescription'
  | 'labTrend'
  | 'prescriptionHistory'
  | 'consultation'
  | 'consultationHistory'
  | 'uploadReport'
  | 'ocrReportDetail'
  | null;

function ocrReportTitle(r: MedicalReportExtraction): string {
  return ocrReportDisplayTitle(r);
}

function ocrReportDate(r: MedicalReportExtraction): string {
  return r.createdAt || r.reportDate || new Date().toISOString();
}

function ocrReportStatus(r: MedicalReportExtraction): 'normal' | 'abnormal' | 'critical' {
  const flags = (r.test_lines || []).map((t) => (t.statusFlag || '').toUpperCase());
  if (flags.some((f) => f.includes('CRIT') || f === 'HH' || f === 'LL')) return 'critical';
  if (flags.some((f) => f === 'H' || f === 'L' || f === 'HIGH' || f === 'LOW')) return 'abnormal';
  const pred = getReportInferenceData(r).prediabetes_risk as { risk_category?: string } | undefined;
  if (pred?.risk_category === 'high') return 'critical';
  if (pred?.risk_category === 'moderate') return 'abnormal';
  return 'normal';
}

/** Restore pipeline fields saved inside structuredJson when loading history. */
function enrichReportWithPipeline(r: MedicalReportExtraction): MedicalReportExtraction {
  const inf = getReportInferenceData(r);
  const sj = r.structuredJson as Record<string, unknown> | null | undefined;
  return {
    ...r,
    structured_features: inf.structured_features,
    prediabetes_risk: inf.prediabetes_risk as MedicalReportExtraction['prediabetes_risk'],
    complications_risk: inf.complications_risk as MedicalReportExtraction['complications_risk'],
    shap_explanation: inf.shap_explanation as MedicalReportExtraction['shap_explanation'],
    progression_forecast: inf.progression_forecast as MedicalReportExtraction['progression_forecast'],
    pipeline: r.pipeline ?? (sj?.pipeline as string[] | undefined),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getTrend(values: number[]): 'up' | 'down' | 'stable' {
  if (values.length < 2) return 'stable';
  const first = values[0];
  const last = values[values.length - 1];
  const range = Math.max(...values) - Math.min(...values);
  const diff = last - first;
  if (range > 0 && Math.abs(diff) / range < 0.05) return 'stable';
  return diff > 0 ? 'up' : 'down';
}

const CHART_W = 280;
const CHART_H = 120;
const PAD = 12;

interface LabTrendChartProps {
  data: { date: string; value: number }[];
  unit: string;
  metric: string;
}

const NORMAL_RANGES: Record<string, { min: number; max: number }> = {
  'HbA1c': { min: 4.0, max: 7.0 },
  'Fasting Glucose': { min: 70, max: 126 },
  'eGFR': { min: 60, max: 150 },
  'BNP': { min: 0, max: 100 },
  'Systolic BP': { min: 90, max: 130 },
  'Creatinine': { min: 0.7, max: 1.3 },
  'Weight': { min: 50, max: 100 },
};

function LabTrendChart({ data, unit, metric }: LabTrendChartProps) {
  const [activePoint, setActivePoint] = useState<number | null>(null);

  if (data.length < 2) return (
    <View style={[chartStyles.wrap, { height: CHART_H, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 12, borderStyle: 'dashed', borderWidth: 1, borderColor: '#e2e8f0' }]}>
      <Text style={{ color: '#94a3b8', fontSize: 11, fontWeight: '600' }}>Historical data needed for trend.</Text>
    </View>
  );

  const values = data.map((d) => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const buffer = (maxVal - minVal) * 0.3 || 2;
  const rangeInfo = NORMAL_RANGES[metric];

  // Dynamic scale focusing on data and normal range
  const plotMin = Math.min(minVal, rangeInfo?.min ?? minVal) - buffer;
  const plotMax = Math.max(maxVal, rangeInfo?.max ?? maxVal) + buffer;
  const range = plotMax - plotMin;

  const plotW = CHART_W - 2 * PAD;
  const plotH = CHART_H - 2 * PAD;

  const points = data.map((d, i) => {
    const x = PAD + (i / (data.length - 1)) * plotW;
    const y = PAD + plotH - ((d.value - plotMin) / range) * plotH;
    const isAbnormal = rangeInfo ? (d.value < rangeInfo.min || d.value > rangeInfo.max) : false;
    return { x, y, v: d.value, isAbnormal, date: d.date, lbl: new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) };
  });

  const trend = getTrend(values);
  const pathPoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  // Normal Range Rect
  let normalYStart = 0, normalHeight = 0;
  if (rangeInfo) {
    normalYStart = PAD + plotH - ((rangeInfo.max - plotMin) / range) * plotH;
    const normalYEnd = PAD + plotH - ((rangeInfo.min - plotMin) / range) * plotH;
    normalHeight = normalYEnd - normalYStart;
  }

  return (
    <View style={chartStyles.wrap}>
      <View style={chartStyles.header}>
        <View>
          <Text style={chartStyles.metricName}>{metric}</Text>
          {rangeInfo && <Text style={{ fontSize: 10, color: '#64748b', fontWeight: '500' }}>Goal: {rangeInfo.min}-{rangeInfo.max} {unit}</Text>}
        </View>
        <View style={[chartStyles.trendBadge, trend === 'up' && chartStyles.trendUp, trend === 'down' && chartStyles.trendDown, trend === 'stable' && chartStyles.trendStable]}>
          {trend === 'up' && <TrendingUp size={12} color="#fff" />}
          {trend === 'down' && <TrendingDown size={12} color="#fff" />}
          <Text style={chartStyles.trendText}>{trend.toUpperCase()}</Text>
        </View>
      </View>

      <View style={{ position: 'relative' }}>
        <Svg width={CHART_W} height={CHART_H} style={chartStyles.svg}>
          <Defs>
            <LinearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#3b82f6" stopOpacity="0.2" />
              <Stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
            </LinearGradient>
          </Defs>

          {/* Normal Range Shading */}
          {rangeInfo && (
            <SvgText x={PAD + 2} y={normalYStart - 2} fontSize="8" fill="#10b981" fontWeight="700">NORMAL ZONE</SvgText>
          )}
          {rangeInfo && (
            <Path
              d={`M ${PAD},${normalYStart} H ${CHART_W - PAD} v ${normalHeight} H ${PAD} Z`}
              fill="#10b98108"
              stroke="#10b98115"
              strokeDasharray="2 2"
            />
          )}

          {/* Area Fill */}
          <Path
            d={`M ${points[0].x},${CHART_H - PAD} L ${pathPoints} L ${points[points.length - 1].x},${CHART_H - PAD} Z`}
            fill="url(#chartFill)"
          />

          {/* Main Line */}
          <Polyline points={pathPoints} fill="none" stroke="#3b82f6" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

          {/* Data Points */}
          {points.map((p, i) => (
            <G key={i}>
              <SvgCircle cx={p.x} cy={p.y} r={activePoint === i ? 6 : 4} fill={p.isAbnormal ? '#ef4444' : '#3b82f6'} stroke="#fff" strokeWidth={2} />
              {!activePoint && i === points.length - 1 && (
                <SvgText x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fill={p.isAbnormal ? '#ef4444' : '#10b981'} fontWeight="800">
                  {p.v}
                </SvgText>
              )}
            </G>
          ))}
        </Svg>

        {/* TOUCH OVERLAYS */}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', paddingHorizontal: PAD }]}>
          {points.map((_, i) => (
            <TouchableOpacity
              key={i}
              style={{ flex: 1 }}
              activeOpacity={1}
              onPressIn={() => setActivePoint(i)}
              onPressOut={() => setActivePoint(null)}
            />
          ))}
        </View>

        {/* POPUP TOOLTIP */}
        {activePoint !== null && (
          <View style={[chartStyles.popup, { left: points[activePoint].x - 40, top: points[activePoint].y - 45 }]}>
            <Text style={chartStyles.popupVal}>{points[activePoint].v} {unit}</Text>
            <Text style={chartStyles.popupDate}>{points[activePoint].lbl}</Text>
          </View>
        )}
      </View>

      <View style={chartStyles.axisX}>
        <Text style={chartStyles.axisLabel}>{points[0].lbl}</Text>
        <Text style={chartStyles.axisLabel}>{points[points.length - 1].lbl}</Text>
      </View>
    </View>
  );
}

const chartStyles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  metricName: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
  trendBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  trendUp: { backgroundColor: '#fee2e2' }, // Soft red
  trendDown: { backgroundColor: '#dcfce7' }, // Soft green
  trendStable: { backgroundColor: '#f1f5f9' },
  trendText: { fontSize: 9, fontWeight: '800', color: '#475569' },
  svg: { alignSelf: 'center' },
  axisX: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2, paddingHorizontal: PAD },
  axisLabel: { fontSize: 9, color: '#94a3b8', fontWeight: '500' },

  popup: {
    position: 'absolute', backgroundColor: '#1e293b', padding: 6, borderRadius: 6, width: 80, alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, elevation: 3
  },
  popupVal: { color: '#fff', fontSize: 11, fontWeight: '800' },
  popupDate: { color: '#94a3b8', fontSize: 9 },
});

export default function PatientCockpitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userName } = useUser();
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedLabReport, setSelectedLabReport] = useState<LabReport | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [patientVisits, setPatientVisits] = useState<Visit[]>([]);
  const [patientReports, setPatientReports] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [prescriptionText, setPrescriptionText] = useState('');
  const [prescriptionHistory, setPrescriptionHistory] = useState<Prescription[]>([]);
  const [consultationHistory, setConsultationHistory] = useState<ConsultationReportRecord[]>([]);
  const [consultationTranscript, setConsultationTranscript] = useState('');
  const [consultationKeywords, setConsultationKeywords] = useState<string[]>([]);
  const [consultationReport, setConsultationReport] =
    useState<ConsultationStructuredReport>(EMPTY_CONSULTATION_REPORT);
  const [addedMeds, setAddedMeds] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [pendingDosageFor, setPendingDosageFor] = useState<string | null>(null);
  const [dosageInput, setDosageInput] = useState('');
  const parseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dosageInputRef = useRef<TextInput>(null);
  const recordingRef = useRef<unknown>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');
  const [isSavingPrescription, setIsSavingPrescription] = useState(false);
  const [isSavingConsultation, setIsSavingConsultation] = useState(false);
  const drugs = drugNames as string[];

  useEffect(() => () => {
    if (parseTimeoutRef.current) clearTimeout(parseTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (pendingDosageFor) {
      const t = setTimeout(() => dosageInputRef.current?.focus(), 100);
      return () => clearTimeout(t);
    }
  }, [pendingDosageFor]);

  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [medicalReports, setMedicalReports] = useState<MedicalReportExtraction[]>([]);
  const [selectedOcrReport, setSelectedOcrReport] = useState<MedicalReportExtraction | null>(null);
  const [uploadImageUri, setUploadImageUri] = useState<string | null>(null);
  const [isUploadingOcr, setIsUploadingOcr] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadStage | null>(null);
  const [lastPipelineResult, setLastPipelineResult] = useState<FullPipelineResult | null>(null);

  const refreshMedicalReports = async (patientId: string) => {
    try {
      const rows = await listPatientMedicalReports(patientId);
      setMedicalReports(
        [...rows].sort((a, b) => ocrReportDate(b).localeCompare(ocrReportDate(a)))
      );
    } catch (e) {
      console.error('Failed to load OCR medical reports:', e);
      setMedicalReports([]);
    }
  };

  useEffect(() => {
    let mounted = true;
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiFetch<Patient>(`/patients/${id}`),
      apiFetch<Visit[]>(`/visits/?patient_id=${encodeURIComponent(id)}`),
      apiFetch<LabReport[]>(`/lab-reports/?patient_id=${encodeURIComponent(id)}`),
      apiFetch<Prescription[]>(`/patients/${encodeURIComponent(id)}/prescriptions`).catch(() => []),
      apiFetch<ConsultationReportRecord[]>(`/patients/${encodeURIComponent(id)}/consultation-reports`).catch(() => []),
      listPatientMedicalReports(id).catch(() => [] as MedicalReportExtraction[]),
    ])
      .then(([p, v, r, rx, consult, ocrRows]) => {
        if (!mounted) return;
        setPatient(p);
        // Most-recent-first feels best for this screen
        setPatientVisits([...v].sort((a, b) => b.date.localeCompare(a.date)));
        setPatientReports([...r].sort((a, b) => b.date.localeCompare(a.date)));
        setPrescriptionHistory(rx);
        setConsultationHistory(consult);
        setMedicalReports(
          [...ocrRows].map(enrichReportWithPipeline).sort((a, b) => ocrReportDate(b).localeCompare(ocrReportDate(a)))
        );
      })
      .catch((e) => {
        console.error("Failed to load patient cockpit data:", e);
        if (!mounted) return;
        setPatient(null);
        setPatientVisits([]);
        setPatientReports([]);
        setPrescriptionHistory([]);
        setConsultationHistory([]);
        setMedicalReports([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  if (loading && !patient) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Loading patient…</Text>
      </View>
    );
  }

  if (!patient) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Patient not found (backend)</Text>
      </View>
    );
  }

  // ... (getStatusColor, appendToPrescription etc. follow)

  // (Finding the render section for Lab Results)
  // Around line 460 in original, now shifted.

  const latestVisit = patientVisits[0];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'stable': return '#10b981';
      case 'follow-up': return '#f59e0b';
      case 'critical': return '#dc2626';
      case 'normal': return '#10b981';
      case 'abnormal': return '#f59e0b';
      default: return '#dc2626';
    }
  };

  const pickLabReportImage = async (useCamera: boolean) => {
    try {
      let result;
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Required', 'Camera permission is needed to scan lab reports.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
      }
      if (!result.canceled) {
        setUploadImageUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert('Error', 'Could not pick image');
    }
  };

  const handleUploadAndStoreReport = async () => {
    if (!uploadImageUri || !id) return;
    setIsUploadingOcr(true);
    setUploadStage('ocr');
    try {
      const saved = enrichReportWithPipeline(
        await uploadMedicalReportForPatient(id, uploadImageUri, undefined, setUploadStage)
      );
      setMedicalReports((prev) =>
        [saved, ...prev.filter((r) => r.id !== saved.id)].sort((a, b) =>
          ocrReportDate(b).localeCompare(ocrReportDate(a))
        )
      );
      setLastPipelineResult({
        ocr_id: '',
        extracted_text: saved.rawTextFull || '',
        medgemma_id: '',
        structured_features: (saved.structured_features || {}) as Record<string, unknown>,
        prediabetes_risk: saved.prediabetes_risk as Record<string, unknown>,
        complications_risk: saved.complications_risk as Record<string, unknown>,
        shap_explanation: saved.shap_explanation as Record<string, unknown>,
        progression_forecast: saved.progression_forecast as Record<string, unknown>,
        inference_status: 'ok',
        pipeline: saved.pipeline || [
          'ocr',
          'medgemma_structured_json',
          'feature_validation',
          'feature_mapping',
          'prediabetes_risk_model',
          'complications_model',
          'shap_explanation',
          'risk_progression_forecast',
        ],
        saved_extraction_id: saved.id,
      });
      setUploadImageUri(null);
      setActiveModal(null);
      setSelectedOcrReport(saved);
      setActiveModal('ocrReportDetail');
      const pred = (saved as MedicalReportExtraction).prediabetes_risk as { risk_category?: string } | undefined;
      const risk = pred?.risk_category;
      Alert.alert(
        'Report saved',
        risk
          ? `Pipeline complete. Prediabetes risk: ${risk}.`
          : saved.pipeline?.includes('ocr_lab_fallback')
            ? 'OCR saved. Risk models used lab values only (MedGemma skipped).'
            : 'OCR complete. Saved to patient history.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      Alert.alert(uploadStage === 'inference' ? 'Models failed' : 'OCR failed', msg);
    } finally {
      setIsUploadingOcr(false);
      setUploadStage(null);
    }
  };

  const openOcrReport = (report: MedicalReportExtraction) => {
    setSelectedOcrReport(enrichReportWithPipeline(report));
    setActiveModal('ocrReportDetail');
  };

  const latestPipelineReport = medicalReports[0];
  const latestPred = latestPipelineReport?.prediabetes_risk as { risk_category?: string; risk_probability?: number } | undefined;

  const currentMedsList = [...patient.currentMedications, ...addedMeds];

  const appendToPrescription = (med: string) => {
    setPrescriptionText((prev) => (prev ? prev + '\n' + med : med));
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(med) || prev.includes(med)) return prev;
      return [...prev, med];
    });
  };

  const parseAndAddMeds = (text: string) => {
    const lines = text.split(/\n/).map((s) => s.trim()).filter(Boolean);
    const valid = lines.filter((l) => l.length >= 3);
    setAddedMeds((prev) => {
      const base = new Set(patient.currentMedications);
      const newOnes = valid.filter((l) => !base.has(l) && !prev.includes(l));
      return newOnes.length ? [...prev, ...newOnes] : prev;
    });
  };

  const handlePrescriptionChange = (text: string) => {
    setPrescriptionText(text);

    if (suggestionTimeoutRef.current) clearTimeout(suggestionTimeoutRef.current);
    suggestionTimeoutRef.current = setTimeout(() => {
      const lines = text.split('\n');
      const lastLine = (lines[lines.length - 1] || '').trim();
      if (lastLine.length >= 2) {
        const q = lastLine.toLowerCase();
        const matches = drugs.filter((d) => d.toLowerCase().startsWith(q));
        setSuggestions(matches.slice(0, 10));
        setShowSuggestions(matches.length > 0);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      suggestionTimeoutRef.current = null;
    }, 180);

    if (parseTimeoutRef.current) clearTimeout(parseTimeoutRef.current);
    parseTimeoutRef.current = setTimeout(() => {
      parseAndAddMeds(text);
      parseTimeoutRef.current = null;
    }, 1400);
  };

  const selectSuggestion = (name: string) => {
    const lines = prescriptionText.split('\n');
    lines[lines.length - 1] = name + ' ';
    setPrescriptionText(lines.join('\n'));
    setShowSuggestions(false);
    setSuggestions([]);
    setPendingDosageFor(name);
    setDosageInput('');
  };

  const confirmDosageAdd = () => {
    if (!pendingDosageFor) return;
    const name = pendingDosageFor;
    const dosage = dosageInput.trim();
    const lines = prescriptionText.split('\n');
    const fullLine = dosage ? `${name} - ${dosage}` : name;
    lines[lines.length - 1] = fullLine;
    setPrescriptionText(lines.join('\n') + '\n');
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(fullLine) || prev.includes(fullLine)) return prev;
      return [...prev, fullLine];
    });
    setPendingDosageFor(null);
    setDosageInput('');
  };

  const skipDosage = () => {
    if (!pendingDosageFor) return;
    const name = pendingDosageFor;
    const lines = prescriptionText.split('\n');
    lines[lines.length - 1] = name;
    setPrescriptionText(lines.join('\n') + '\n');
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(name) || prev.includes(name)) return prev;
      return [...prev, name];
    });
    setPendingDosageFor(null);
    setDosageInput('');
  };

  const handlePrint = async () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Prescription</title></head><body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 600px;">
<h2>Prescription</h2>
<p><strong>Patient:</strong> ${escapeHtml(patient.name)}</p>
<p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
<p><strong>Prescribing Physician:</strong> ${escapeHtml(userName)}</p>
<hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;"/>
<pre style="white-space: pre-wrap; font-family: inherit; font-size: 14px; line-height: 1.5;">${escapeHtml(prescriptionText) || '(No medications prescribed)'}</pre>
</body></html>`;
    try {
      // expo-print is optional: if missing, we fall back to window.print on web
      // @ts-ignore -- module may be missing until: npx expo install expo-print
      const Print = await import('expo-print');
      await Print.printAsync({ html });
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          win.print();
          win.close();
        }
      }
    }
  };

  const resetConsultationDraft = () => {
    setConsultationTranscript('');
    setConsultationKeywords([]);
    setConsultationReport({ ...EMPTY_CONSULTATION_REPORT });
    setAudioUri(null);
    setLastTranscript('');
    setVoiceError(null);
    setIsTranscribing(false);
    setIsSavingConsultation(false);
    setIsRecording(false);
    setIsPaused(false);
    recordingRef.current = null;
  };

  const openConsultationModal = () => {
    resetConsultationDraft();
    setActiveModal('consultation');
  };

  const startVoiceRecording = async () => {
    try {
      setVoiceError(null);
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        setVoiceError('Microphone permission denied');
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      recordingRef.current = rec;
      setAudioUri(null);
      setIsRecording(true);
      setIsPaused(false);
    } catch (e) {
      console.error(e);
      setVoiceError('Failed to start recording');
    }
  };

  const pauseVoiceRecording = async () => {
    try {
      const rec = recordingRef.current as { pauseAsync?: () => Promise<void> } | null;
      if (!rec?.pauseAsync) return;
      await rec.pauseAsync();
      setIsPaused(true);
    } catch (e) {
      console.error(e);
      setVoiceError('Failed to pause recording');
    }
  };

  const resumeVoiceRecording = async () => {
    try {
      const rec = recordingRef.current as { startAsync?: () => Promise<void> } | null;
      if (!rec?.startAsync) return;
      await rec.startAsync();
      setIsPaused(false);
    } catch (e) {
      console.error(e);
      setVoiceError('Failed to resume recording');
    }
  };

  const stopVoiceRecording = async () => {
    try {
      const rec = recordingRef.current as { stopAndUnloadAsync?: () => Promise<void>; getURI?: () => string | null } | null;
      if (!rec?.stopAndUnloadAsync) return;
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI?.() ?? null;
      setAudioUri(uri);
      setIsRecording(false);
      setIsPaused(false);
      recordingRef.current = null;
    } catch (e) {
      console.error(e);
      setVoiceError('Failed to stop recording');
    }
  };

  const transcribeRecordedAudio = async () => {
    if (!audioUri) {
      setVoiceError('No recorded audio found');
      return;
    }
    try {
      setVoiceError(null);
      setIsTranscribing(true);
      // Live-recording flow: send raw audio bytes (no multipart upload field / no file picker).
      const audioResp = await fetch(audioUri);
      const audioBlob = await audioResp.blob();
      const result = await apiFetch<ConsultationTranscriptionResult>('/consultations/transcribe-live', {
        method: 'POST',
        timeoutMs: 180000,
        headers: {
          'Content-Type': (audioBlob.type || 'audio/m4a'),
          'x-audio-name': `consultation-${Date.now()}.m4a`,
        },
        body: audioBlob,
      });
      setLastTranscript(result.transcript || '');
      setConsultationTranscript(result.transcript || '');
      setConsultationReport(result.report);
      setConsultationKeywords(result.highlighted_keywords || []);
    } catch (e) {
      console.error(e);
      setVoiceError(e instanceof Error ? e.message : 'Transcription failed');
    } finally {
      setIsTranscribing(false);
    }
  };

  const saveConsultationReport = async () => {
    if (!patient?.id) return;
    if (!consultationTranscript.trim()) {
      setVoiceError('Transcript is empty. Please record and transcribe first.');
      return;
    }
    try {
      setVoiceError(null);
      setIsSavingConsultation(true);
      const saved = await apiFetch<ConsultationReportRecord>(`/patients/${encodeURIComponent(patient.id)}/consultation-reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorName: userName,
          transcript: consultationTranscript,
          report: consultationReport,
        }),
      });
      setConsultationHistory((prev) => [saved, ...prev]);
      resetConsultationDraft();
      setActiveModal(null);
    } catch (e) {
      console.error(e);
      setVoiceError(e instanceof Error ? e.message : 'Failed to save consultation report');
    } finally {
      setIsSavingConsultation(false);
    }
  };

  const savePrescription = async () => {
    if (!patient?.id) return;
    const text = prescriptionText.trim();
    if (!text) {
      setVoiceError('Prescription text is empty');
      return;
    }
    try {
      setVoiceError(null);
      setIsSavingPrescription(true);
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const body = {
        doctorName: userName,
        bodyText: text,
        transcriptText: lastTranscript || undefined,
        medications: lines.filter((l) => /mg|ml|tablet|capsule|tab|syrup|once|twice|daily/i.test(l)),
        notes: lines.filter((l) => !/take|before|after|daily|times|hours|sleep|food/i.test(l)).slice(0, 8).join('\n') || undefined,
        instructions: lines.filter((l) => /take|before|after|daily|times|hours|sleep|food/i.test(l)).slice(0, 8).join('\n') || undefined,
      };
      const saved = await apiFetch<Prescription>(`/patients/${encodeURIComponent(patient.id)}/prescriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setPrescriptionHistory((prev) => [saved, ...prev]);
      setActiveModal(null);
    } catch (e) {
      console.error(e);
      setVoiceError(e instanceof Error ? e.message : 'Failed to save prescription');
    } finally {
      setIsSavingPrescription(false);
    }
  };

  // --- MOCK DATA FOR NEW WIDGETS ---
  const treatmentSessions = [
    { id: 1, name: 'Session 1', status: 'completed', date: 'Jan 10' },
    { id: 2, name: 'Session 2', status: 'completed', date: 'Jan 17' },
    { id: 3, name: 'Session 3', status: 'next', date: 'Thu 10:00' },
    { id: 4, name: 'Session 4', status: 'scheduled', date: 'Jan 31' },
    { id: 5, name: 'Session 5', status: 'scheduled', date: 'Feb 07' },
  ];

  // ---------------------------------

  const DetailModal = ({ title, children, visible, onClose }: { title: string, children: React.ReactNode, visible: boolean, onClose: () => void }) => (
    <Modal animationType="slide" transparent={true} visible={visible} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <X size={24} color="#64748b" />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea}>

        {/* Compact Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatarTiny}>
              <User size={20} color="#64748b" />
            </View>
            <Text style={styles.headerName}>{patient.name}</Text>
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{patient.age}y • {patient.gender}</Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <View style={styles.infoPill}>
              <Phone size={12} color="#64748b" />
              <Text style={styles.infoPillText}>{patient.phone}</Text>
            </View>
            <View style={[styles.statusTag, { backgroundColor: getStatusColor(patient.status) }]}>
              <Text style={styles.statusTagText}>{patient.status.toUpperCase()}</Text>
            </View>
          </View>
        </View>

        {/* PV2: Main Dashboard Grid */}
        <View style={styles.dashboard}>

          {/* LEFT — Care, Prescription, Medications */}
          <View style={styles.paneLeft}>
            <View style={styles.paneHeader}>
              <Text style={styles.paneTitle}>Care & Prescriptions</Text>
            </View>
            <ScrollView
              style={styles.paneBody}
              contentContainerStyle={styles.paneBodyScroll}
              showsVerticalScrollIndicator
            >
              <View style={styles.flagsRow}>
                {patient.allergies.length > 0 && (
                  <View style={[styles.flagChip, { backgroundColor: '#fef2f2' }]}>
                    <Text style={[styles.flagText, { color: '#b91c1c' }]}>Allergies ({patient.allergies.length})</Text>
                  </View>
                )}
                {patient.chronicDiseases.length > 0 && (
                  <View style={[styles.flagChip, { backgroundColor: '#eff6ff' }]}>
                    <Text style={[styles.flagText, { color: '#1d4ed8' }]}>Chronic ({patient.chronicDiseases.length})</Text>
                  </View>
                )}
              </View>
              <View style={styles.sectionSpacer} />
              <TouchableOpacity style={styles.writePrescriptionBtn} onPress={() => setActiveModal('prescription')}>
                <Pill size={18} color="#fff" />
                <Text style={styles.writePrescriptionBtnText}>Write Prescription</Text>
              </TouchableOpacity>
              <View style={styles.sectionSpacer} />
              <View style={styles.cardSimpleCompact}>
                <Text style={styles.cardSimpleTitle}>Medications ({patient.currentMedications.length})</Text>
                {patient.currentMedications.slice(0, 2).map((med, i) => (
                  <View key={i} style={styles.medRow}>
                    <Pill size={14} color="#3b82f6" />
                    <Text style={styles.medName} numberOfLines={1}>{med}</Text>
                    <ChevronRight size={14} color="#cbd5e1" />
                  </View>
                ))}
                <View style={styles.medFooter}>
                  <TouchableOpacity onPress={() => setActiveModal('meds')}>
                    <Text style={styles.linkTextSmall}>View all</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.refillBtn}>
                    <RotateCcw size={12} color="#fff" />
                    <Text style={styles.refillBtnText}>Refill</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.sectionSpacer} />
              <View style={styles.cardSimpleCompact}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <FileText size={16} color="#2563eb" />
                  <Text style={styles.cardSimpleTitle}>Prescription Reports</Text>
                </View>
                {prescriptionHistory.length > 0 ? (
                  <>
                    {prescriptionHistory.slice(0, 3).map((rx) => (
                      <View key={rx.id} style={styles.rxRow}>
                        <Text style={styles.rxDate} numberOfLines={1}>
                          {rx.createdAt ? new Date(rx.createdAt).toLocaleString() : 'Saved'}
                        </Text>
                        <Text style={styles.rxPreview} numberOfLines={2}>
                          {rx.bodyText}
                        </Text>
                      </View>
                    ))}
                    <TouchableOpacity onPress={() => setActiveModal('prescriptionHistory')}>
                      <Text style={styles.linkTextSmall}>View all saved prescriptions</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <Text style={styles.emptyText}>No saved prescription reports yet.</Text>
                )}
              </View>
            </ScrollView>
          </View>

          {/* CENTER PANE - ACTIVE TREATMENT */}
          <View style={styles.paneCenter}>

            {/* TOP: TREATMENT PROGRESS CARD */}
            <View style={styles.treatmentCard}>
              <View style={styles.paneHeaderNoBorder}>
                <Text style={styles.paneTitle}>Treatment Progress</Text>
              </View>
              <View style={styles.treatmentContent}>
                <View style={styles.treatmentList}>
                  {treatmentSessions.slice(0, 4).map((session, idx) => (
                    <View key={idx} style={styles.sessionRow}>
                      {session.status === 'completed' ? (
                        <Check size={16} color="#10b981" />
                      ) : session.status === 'next' ? (
                        <Circle size={16} color="#3b82f6" strokeWidth={3} />
                      ) : (
                        <Circle size={16} color="#e2e8f0" />
                      )}
                      <Text style={[
                        styles.sessionText,
                        session.status === 'completed' && styles.textCompleted,
                        session.status === 'next' && styles.textNext
                      ]}>
                        {session.name}
                      </Text>
                      {session.status === 'next' && (
                        <View style={styles.nextBadge}>
                          <Text style={styles.nextBadgeText}>{session.date}</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
                {/* Visual Progress Circle Hack */}
                <View style={styles.progressCircleContainer}>
                  <View style={styles.progressCircle}>
                    <Text style={styles.progressPercent}>40%</Text>
                    <Text style={styles.progressLabel}>Complete</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* BOTTOM: ACTIVE VISIT */}
            <View style={styles.activeVisitCard}>
              <View style={styles.paneHeaderNoBorder}>
                <Text style={styles.paneTitle}>Latest Visit</Text>
                <View style={styles.dateTag}>
                  <Text style={styles.dateTagText}>{latestVisit ? new Date(latestVisit.date).toLocaleDateString() : 'N/A'}</Text>
                </View>
              </View>

              {latestVisit ? (
                <View style={styles.visitContentScroll}>
                  <Text style={styles.visitMain}>{latestVisit.chiefComplaint}</Text>
                  <Text style={styles.visitSub}>Dx: {latestVisit.diagnosis}</Text>
                  <Text style={styles.visitBody} numberOfLines={2}>{latestVisit.notes}</Text>
                </View>
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>No active visit.</Text>
                </View>
              )}

              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.primaryBtn} onPress={openConsultationModal}>
                  <Plus size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Start Consultation</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => setActiveModal('visits')}>
                  <Text style={styles.secondaryBtnText}>History</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.consultSummaryCard}>
                <View style={styles.consultSummaryHeader}>
                  <Text style={styles.consultSummaryTitle}>Consultation Reports</Text>
                  <TouchableOpacity onPress={() => setActiveModal('consultationHistory')}>
                    <Text style={styles.linkTextSmall}>View all</Text>
                  </TouchableOpacity>
                </View>
                {consultationHistory.length > 0 ? (
                  <View style={styles.consultSummaryBody}>
                    <Text style={styles.consultSummaryDate}>
                      {consultationHistory[0].createdAt
                        ? new Date(consultationHistory[0].createdAt).toLocaleString()
                        : 'Saved'}
                    </Text>
                    <Text style={styles.consultSummaryText} numberOfLines={2}>
                      {consultationHistory[0].report?.chief_complaint || consultationHistory[0].transcript || 'No summary'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.emptyText}>No consultation report saved yet.</Text>
                )}
              </View>
            </View>
          </View>

          {/* RIGHT — Clinical AI + Lab Results (replaces separate AI Assistant page) */}
          <View style={styles.paneRight}>
            <View style={[styles.paneHeader, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
              <Text style={styles.paneTitle}>Clinical AI & Labs</Text>
              <TouchableOpacity
                style={styles.uploadReportBtn}
                onPress={() => {
                  setUploadImageUri(null);
                  setActiveModal('uploadReport');
                }}
              >
                <Upload size={14} color="#fff" />
                <Text style={styles.uploadReportBtnText}>Analyze report</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.paneBody}>
              {(lastPipelineResult || latestPipelineReport) && (
                <TouchableOpacity
                  style={styles.pipelineSummaryCard}
                  onPress={() => latestPipelineReport && openOcrReport(latestPipelineReport)}
                >
                  <Text style={styles.pipelineSummaryTitle}>Latest clinical AI run</Text>
                  <Text style={styles.pipelineSummarySteps}>
                    OCR → MedGemma JSON → Models → SHAP → Forecast
                  </Text>
                  {latestPred ? (
                    <Text style={styles.pipelineSummaryRisk}>
                      Prediabetes: {latestPred.risk_category} ({latestPred.risk_probability})
                    </Text>
                  ) : (
                    <Text style={styles.pipelineSummaryRisk}>Tap to view structured features & risks</Text>
                  )}
                </TouchableOpacity>
              )}
              {latestVisit && (
                <>
                  <View style={styles.vitalsCompact}>
                    <View style={styles.vitalRow}>
                      <View style={styles.vitalCell}>
                        <Text style={styles.vitalLabelShort}>BP</Text>
                        <Text style={styles.vitalValueShort}>{latestVisit.vitalSigns.bloodPressure}</Text>
                      </View>
                      <View style={styles.vitalCell}>
                        <Text style={styles.vitalLabelShort}>HR</Text>
                        <Text style={[styles.vitalValueShort, { color: '#be185d' }]}>{latestVisit.vitalSigns.heartRate}</Text>
                      </View>
                    </View>
                    <View style={styles.vitalRow}>
                      <View style={styles.vitalCell}>
                        <Text style={styles.vitalLabelShort}>Temp</Text>
                        <Text style={[styles.vitalValueShort, { color: '#b45309' }]}>{latestVisit.vitalSigns.temperature}°</Text>
                      </View>
                      <View style={styles.vitalCell}>
                        <Text style={styles.vitalLabelShort}>SpO2</Text>
                        <Text style={[styles.vitalValueShort, { color: '#0e7490' }]}>{latestVisit.vitalSigns.oxygenSaturation}%</Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.divider} />
                </>
              )}
              <View style={[styles.section, styles.sectionFill]}>
                <Text style={styles.label}>Recent Reports</Text>
                <View style={styles.reportList}>
                  {medicalReports.slice(0, 5).map((report) => {
                    const status = ocrReportStatus(report);
                    const riskLine = ocrReportRiskSnippet(report);
                    const pred = report.prediabetes_risk as { risk_category?: string; risk_probability?: number } | undefined;
                    return (
                      <TouchableOpacity
                        key={`ocr-${report.id}`}
                        style={styles.ocrReportListCard}
                        onPress={() => openOcrReport(report)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.ocrReportListTop}>
                          <View style={styles.ocrReportListIcon}>
                            <FileText size={14} color="#2563eb" />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.reportName} numberOfLines={1}>{ocrReportTitle(report)}</Text>
                            <Text style={styles.reportDate}>
                              {new Date(ocrReportDate(report)).toLocaleDateString()} · {report.test_lines?.length ?? 0} tests
                            </Text>
                          </View>
                          <View style={[styles.statusBadgeSmall, { backgroundColor: getStatusColor(status) }]}>
                            <Text style={styles.statusTextSmall}>{status}</Text>
                          </View>
                        </View>
                        {riskLine ? (
                          <Text style={[styles.ocrRiskSnippet, { color: riskLevelColor(pred?.risk_category, pred?.risk_probability) }]}>
                            {riskLine}
                          </Text>
                        ) : null}
                        {ocrReportComplicationsSnippet(report) ? (
                          <Text style={[styles.ocrCompSnippet, { color: '#7c3aed' }]}>
                            {ocrReportComplicationsSnippet(report)}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                  {patientReports.slice(0, 5).map((report) => {
                    const isExpanded = expandedReportId === report.id;
                    const reportMetrics = reportTitleToMetrics[report.title] || [];
                    const primaryMetric = reportMetrics[0];

                    return (
                      <View key={report.id} style={isExpanded ? styles.reportRowExpanded : styles.reportRowCompactWrapper}>
                        <TouchableOpacity
                          style={styles.reportRowCompact}
                          onPress={() => {
                            if (primaryMetric) {
                              setExpandedReportId(isExpanded ? null : report.id);
                            } else {
                              setActiveModal('reports');
                            }
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {report.type === 'lab' && <TrendingUp size={12} color="#3b82f6" />}
                              <Text style={styles.reportName} numberOfLines={1}>{report.title}</Text>
                            </View>
                            <Text style={styles.reportDate}>{new Date(report.date).toLocaleDateString()}</Text>
                          </View>
                          <View style={[styles.statusBadgeSmall, { backgroundColor: getStatusColor(report.status) }]}>
                            <Text style={styles.statusTextSmall}>{report.status}</Text>
                          </View>
                        </TouchableOpacity>

                        {isExpanded && report.type === 'lab' && primaryMetric && (
                          <View style={styles.inlineTrendContainer}>
                            {(() => {
                              const mData = labValueHistory
                                .filter(p => p.patientId === id && p.metric === primaryMetric)
                                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                              return (
                                <LabTrendChart
                                  key={primaryMetric}
                                  data={mData}
                                  metric={primaryMetric}
                                  unit={mData[0]?.unit || ''}
                                />
                              );
                            })()}
                          </View>
                        )}
                      </View>
                    );
                  })}
                  <TouchableOpacity style={styles.moreBtn} onPress={() => setActiveModal('reports')}>
                    <Text style={styles.moreBtnText}>View all reports</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* MODALS (Kept same as before) */}
        <DetailModal title="Medications" visible={activeModal === 'meds'} onClose={() => setActiveModal(null)}>
          {patient.currentMedications.map((med, i) => (
            <View key={i} style={styles.modalListItem}>
              <Pill size={20} color="#64748b" />
              <Text style={styles.modalListText}>{med}</Text>
            </View>
          ))}
        </DetailModal>

        <DetailModal title="Visit History" visible={activeModal === 'visits'} onClose={() => setActiveModal(null)}>
          {patientVisits.map((visit) => (
            <View key={visit.id} style={styles.modalCard}>
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalDate}>{new Date(visit.date).toLocaleDateString()}</Text>
                <Text style={styles.modalType}>{visit.type === 'new' ? 'New' : 'Follow-up'}</Text>
              </View>
              <Text style={styles.modalMainText}>{visit.chiefComplaint}</Text>
              <Text style={styles.modalSubText}>Dx: {visit.diagnosis}</Text>
              <Text style={styles.modalNote}>{visit.notes}</Text>
            </View>
          ))}
        </DetailModal>

        <DetailModal title="Reports" visible={activeModal === 'reports'} onClose={() => setActiveModal(null)}>
          {medicalReports.length > 0 && (
            <Text style={[styles.label, { marginBottom: 8 }]}>OCR lab reports</Text>
          )}
          {medicalReports.map((report) => {
            const riskLine = ocrReportRiskSnippet(report);
            const pred = report.prediabetes_risk as { risk_category?: string; risk_probability?: number } | undefined;
            return (
              <TouchableOpacity
                key={`ocr-all-${report.id}`}
                style={styles.ocrReportListCard}
                onPress={() => openOcrReport(report)}
                activeOpacity={0.75}
              >
                <View style={styles.ocrReportListTop}>
                  <View style={styles.ocrReportListIcon}>
                    <FileText size={14} color="#2563eb" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.modalMainText} numberOfLines={1}>{ocrReportTitle(report)}</Text>
                    <Text style={styles.modalDate}>
                      {new Date(ocrReportDate(report)).toLocaleDateString()} · {report.test_lines?.length ?? 0} tests
                    </Text>
                  </View>
                  <View style={[styles.statusTag, { backgroundColor: getStatusColor(ocrReportStatus(report)) }]}>
                    <Text style={styles.statusTagText}>{ocrReportStatus(report)}</Text>
                  </View>
                </View>
                {formatOcrPatientHeader(report) ? (
                  <Text style={styles.modalNote} numberOfLines={2}>{formatOcrPatientHeader(report)}</Text>
                ) : null}
                {riskLine ? (
                  <Text style={[styles.ocrRiskSnippet, { color: riskLevelColor(pred?.risk_category, pred?.risk_probability) }]}>
                    {riskLine}
                  </Text>
                ) : null}
                {ocrReportComplicationsSnippet(report) ? (
                  <Text style={styles.ocrCompSnippet}>{ocrReportComplicationsSnippet(report)}</Text>
                ) : null}
                <Text style={styles.labTrendHint}>Tap for full AI analysis</Text>
              </TouchableOpacity>
            );
          })}
          {patientReports.length > 0 && medicalReports.length > 0 && (
            <Text style={[styles.label, { marginTop: 12, marginBottom: 8 }]}>Other reports</Text>
          )}
          {patientReports.map((report) => (
            <TouchableOpacity
              key={report.id}
              style={styles.modalCard}
              onPress={report.type === 'lab' ? () => { setSelectedLabReport(report); setActiveModal('labTrend'); } : undefined}
              activeOpacity={report.type === 'lab' ? 0.7 : 1}
            >
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalMainText}>{report.title}</Text>
                <View style={[styles.statusTag, { backgroundColor: getStatusColor(report.status) }]}>
                  <Text style={styles.statusTagText}>{report.status}</Text>
                </View>
              </View>
              <Text style={styles.modalDate}>{new Date(report.date).toLocaleDateString()} - {report.type.toUpperCase()}</Text>
              <Text style={styles.modalNote}>{report.results}</Text>
              {report.type === 'lab' && <Text style={styles.labTrendHint}>Tap to see line chart</Text>}
            </TouchableOpacity>
          ))}
        </DetailModal>

        <DetailModal
          title={selectedLabReport ? `${selectedLabReport.title} – Trend` : 'Lab Trend'}
          visible={activeModal === 'labTrend'}
          onClose={() => { setActiveModal(null); setSelectedLabReport(null); }}
        >
          {selectedLabReport && (() => {
            const metrics = reportTitleToMetrics[selectedLabReport.title] ?? [];
            const series = metrics.map((metric) => {
              const pts = labValueHistory
                .filter((p) => p.patientId === id && p.metric === metric)
                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
              const unit = pts[0]?.unit ?? '';
              return { metric, unit, data: pts.map((p) => ({ date: p.date, value: p.value })) };
            }).filter((s) => s.data.length >= 2);
            return (
              <>
                <View style={styles.modalCardHeader}>
                  <Text style={styles.modalDate}>{new Date(selectedLabReport.date).toLocaleDateString()}</Text>
                  <View style={[styles.statusTag, { backgroundColor: getStatusColor(selectedLabReport.status) }]}>
                    <Text style={styles.statusTagText}>{selectedLabReport.status}</Text>
                  </View>
                </View>
                {selectedLabReport.results ? <Text style={styles.modalNote}>{selectedLabReport.results}</Text> : null}
                <Text style={styles.label}>Line Chart</Text>
                {series.length > 0 ? series.map((s) => (
                  <LabTrendChart key={s.metric} data={s.data} unit={s.unit} metric={s.metric} />
                )) : <Text style={styles.modalNote}>No trend data for this report. We need at least 2 values over time.</Text>}
              </>
            );
          })()}
        </DetailModal>

        <DetailModal
          title="Clinical AI pipeline — upload report"
          visible={activeModal === 'uploadReport'}
          onClose={() => {
            if (!isUploadingOcr) {
              setActiveModal(null);
              setUploadImageUri(null);
            }
          }}
        >
          <Text style={styles.modalNote}>
            Pipeline: OCR → MedGemma JSON → validate → map → prediabetes & complications models → SHAP → forecast.
          </Text>
          {uploadImageUri ? (
            <Image source={{ uri: uploadImageUri }} style={styles.uploadPreview} resizeMode="contain" />
          ) : null}
          <View style={styles.uploadActionsRow}>
            <TouchableOpacity
              style={styles.secondaryBtnWide}
              onPress={() => pickLabReportImage(false)}
              disabled={isUploadingOcr}
            >
              <Text style={styles.secondaryBtnText}>Gallery</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtnWide}
              onPress={() => pickLabReportImage(true)}
              disabled={isUploadingOcr}
            >
              <Text style={styles.secondaryBtnText}>Camera</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 12, opacity: !uploadImageUri || isUploadingOcr ? 0.6 : 1 }]}
            onPress={handleUploadAndStoreReport}
            disabled={!uploadImageUri || isUploadingOcr}
          >
            {isUploadingOcr ? (
              <>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.primaryBtnText}>
                  {uploadStage === 'inference'
                    ? 'Running risk models…'
                    : 'OCR scanning (1–3 min)…'}
                </Text>
              </>
            ) : (
              <>
                <Upload size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Run full pipeline & save</Text>
              </>
            )}
          </TouchableOpacity>
        </DetailModal>

        <DetailModal
          title={selectedOcrReport ? ocrReportTitle(selectedOcrReport) : 'Lab report'}
          visible={activeModal === 'ocrReportDetail'}
          onClose={() => {
            setActiveModal(null);
            setSelectedOcrReport(null);
          }}
        >
          {selectedOcrReport ? (
            <OcrReportDetailPanel
              report={selectedOcrReport}
              statusLabel={ocrReportStatus(selectedOcrReport)}
              statusColor={getStatusColor(ocrReportStatus(selectedOcrReport))}
              dateLabel={new Date(ocrReportDate(selectedOcrReport)).toLocaleString()}
            />
          ) : null}
        </DetailModal>

        {/* Write Prescription Modal: Current Medications (drag/tap) + text area + dosage step + Print */}
        <DetailModal
          title="Start Consultation"
          visible={activeModal === 'consultation'}
          onClose={() => {
            resetConsultationDraft();
            setActiveModal(null);
          }}
        >
          <Text style={styles.label}>Consultation Voice Recorder</Text>
          <View style={styles.voiceControls}>
            {!isRecording ? (
              <TouchableOpacity style={styles.voiceBtnPrimary} onPress={startVoiceRecording}>
                <Mic size={16} color="#fff" />
                <Text style={styles.voiceBtnPrimaryText}>Start Recording</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity style={styles.voiceBtn} onPress={isPaused ? resumeVoiceRecording : pauseVoiceRecording}>
                  {isPaused ? <Mic size={15} color="#0f172a" /> : <Pause size={15} color="#0f172a" />}
                  <Text style={styles.voiceBtnText}>{isPaused ? 'Resume' : 'Pause'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.voiceBtnDanger} onPress={stopVoiceRecording}>
                  <Square size={15} color="#fff" />
                  <Text style={styles.voiceBtnDangerText}>Stop</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.voiceBtn} onPress={transcribeRecordedAudio} disabled={!audioUri || isTranscribing}>
              <FileText size={15} color="#0f172a" />
              <Text style={styles.voiceBtnText}>{isTranscribing ? 'Transcribing…' : 'Generate Report'}</Text>
            </TouchableOpacity>
          </View>
          {isRecording ? <Text style={styles.recordingLiveText}>Recording live consultation...</Text> : null}
          {voiceError ? <Text style={styles.voiceError}>{voiceError}</Text> : null}
          {consultationHistory.length > 0 ? (
            <Text style={styles.voiceMeta}>Previous saved consultation reports: {consultationHistory.length}</Text>
          ) : null}

          <Text style={[styles.label, { marginTop: 12 }]}>Transcript</Text>
          <TextInput
            style={[styles.prescriptionInput, styles.consultInputBox]}
            multiline
            value={consultationTranscript}
            onChangeText={setConsultationTranscript}
            placeholder="Transcript will appear here..."
            placeholderTextColor="#94a3b8"
          />

          {consultationKeywords.length > 0 && (
            <>
              <Text style={[styles.label, { marginTop: 10 }]}>Highlighted Keywords</Text>
              <Text style={styles.keywordText}>{consultationKeywords.slice(0, 16).join(', ')}</Text>
            </>
          )}

          <Text style={[styles.label, { marginTop: 12 }]}>Structured Medical Report</Text>
          <TextInput style={styles.consultField} value={consultationReport.chief_complaint} onChangeText={(v) => setConsultationReport((r) => ({ ...r, chief_complaint: v }))} placeholder="Chief complaint" />
          <TextInput style={styles.consultField} value={consultationReport.symptoms.join(', ')} onChangeText={(v) => setConsultationReport((r) => ({ ...r, symptoms: v.split(',').map((x) => x.trim()).filter(Boolean) }))} placeholder="Symptoms (comma separated)" />
          <TextInput style={styles.consultField} value={consultationReport.duration} onChangeText={(v) => setConsultationReport((r) => ({ ...r, duration: v }))} placeholder="Duration" />
          <TextInput style={styles.consultField} value={consultationReport.medical_history.join(', ')} onChangeText={(v) => setConsultationReport((r) => ({ ...r, medical_history: v.split(',').map((x) => x.trim()).filter(Boolean) }))} placeholder="Medical history (comma separated)" />
          <TextInput style={styles.consultField} value={consultationReport.medications.join(', ')} onChangeText={(v) => setConsultationReport((r) => ({ ...r, medications: v.split(',').map((x) => x.trim()).filter(Boolean) }))} placeholder="Medications (comma separated)" />
          <TextInput style={[styles.consultField, styles.consultFieldMulti]} multiline value={consultationReport.doctor_notes} onChangeText={(v) => setConsultationReport((r) => ({ ...r, doctor_notes: v }))} placeholder="Doctor notes" />
          <TextInput style={styles.consultField} value={consultationReport.impression} onChangeText={(v) => setConsultationReport((r) => ({ ...r, impression: v }))} placeholder="Impression" />

          <TouchableOpacity style={styles.savePrescriptionBtn} onPress={saveConsultationReport} disabled={isSavingConsultation}>
            <Save size={18} color="#fff" />
            <Text style={styles.printBtnText}>{isSavingConsultation ? 'Saving…' : 'Save Consultation Report'}</Text>
          </TouchableOpacity>
        </DetailModal>

        <DetailModal
          title="Consultation Reports"
          visible={activeModal === 'consultationHistory'}
          onClose={() => setActiveModal(null)}
        >
          {consultationHistory.length === 0 ? (
            <Text style={styles.emptyText}>No consultation report saved yet.</Text>
          ) : (
            consultationHistory.map((c) => (
              <View key={c.id} style={styles.modalCard}>
                <View style={styles.modalCardHeader}>
                  <Text style={styles.modalDate}>
                    {c.createdAt ? new Date(c.createdAt).toLocaleString() : 'Saved'}
                  </Text>
                  <Text style={styles.modalType}>CONSULT</Text>
                </View>
                <Text style={styles.modalSubText}>Chief complaint: {c.report?.chief_complaint || '-'}</Text>
                {c.report?.symptoms?.length ? (
                  <Text style={styles.modalNote}>Symptoms: {c.report.symptoms.join(', ')}</Text>
                ) : null}
                {c.report?.impression ? <Text style={styles.modalNote}>Impression: {c.report.impression}</Text> : null}
                {c.transcript ? <Text style={styles.modalNote}>{c.transcript}</Text> : null}
              </View>
            ))
          )}
        </DetailModal>

        <DetailModal
          title="Write Prescription"
          visible={activeModal === 'prescription'}
          onClose={() => { setPendingDosageFor(null); setDosageInput(''); setActiveModal(null); }}
        >
          <Text style={styles.label}>Current Medications</Text>
          <View style={styles.medChipsRow}>
            {currentMedsList.map((med, i) => (
              <TouchableOpacity
                key={`${med}-${i}`}
                style={styles.medChip}
                onPress={() => appendToPrescription(med)}
                {...(Platform.OS === 'web'
                  ? {
                    draggable: true,
                    onDragStart: (e: unknown) => {
                      const ev = e as { dataTransfer?: { setData: (a: string, b: string) => void; effectAllowed: string } };
                      ev.dataTransfer?.setData?.('text/plain', med);
                      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
                    },
                  }
                  : {})}
              >
                <Pill size={14} color="#3b82f6" />
                <Text style={styles.medChipText}>{med}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View
            style={styles.prescriptionDropZone}
            {...(Platform.OS === 'web'
              ? {
                onDragOver: (e: unknown) => {
                  (e as { preventDefault: () => void }).preventDefault();
                  const ev = e as { dataTransfer?: { dropEffect: string } };
                  if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
                },
                onDrop: (e: unknown) => {
                  (e as { preventDefault: () => void }).preventDefault();
                  const t = (e as { dataTransfer?: { getData: (t: string) => string } }).dataTransfer?.getData?.('text/plain');
                  if (t) appendToPrescription(t);
                },
              }
              : {})}
          >
            <TextInput
              nativeID="prescription-input"
              id="prescription-input"
              style={styles.prescriptionInput}
              placeholder="Type 2+ letters for drug suggestions, or drag from above…"
              placeholderTextColor="#94a3b8"
              multiline
              value={prescriptionText}
              onChangeText={handlePrescriptionChange}
            />
            {showSuggestions && suggestions.length > 0 && (
              <View style={styles.suggestionsBox}>
                <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={styles.suggestionsScroll}>
                  {suggestions.map((name) => (
                    <TouchableOpacity
                      key={name}
                      style={styles.suggestionItem}
                      onPress={() => selectSuggestion(name)}
                    >
                      <Pill size={14} color="#3b82f6" />
                      <Text style={styles.suggestionText}>{name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {pendingDosageFor != null && (
            <View style={styles.dosageBar}>
              <Text style={styles.dosageLabel}>Dosage for {pendingDosageFor} (e.g. 500mg, 10mg twice daily)</Text>
              <View style={styles.dosageRow}>
                <TextInput
                  nativeID="dosage-input"
                  id="dosage-input"
                  ref={dosageInputRef}
                  style={styles.dosageInput}
                  placeholder="Dosage (optional)"
                  placeholderTextColor="#94a3b8"
                  value={dosageInput}
                  onChangeText={setDosageInput}
                  onSubmitEditing={confirmDosageAdd}
                />
                <TouchableOpacity style={styles.dosageAddBtn} onPress={confirmDosageAdd}>
                  <Text style={styles.dosageAddBtnText}>Add</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dosageSkipBtn} onPress={skipDosage}>
                  <Text style={styles.dosageSkipBtnText}>Skip</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity style={styles.printBtn} onPress={handlePrint}>
            <FileText size={18} color="#fff" />
            <Text style={styles.printBtnText}>Print Prescription</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.savePrescriptionBtn} onPress={savePrescription} disabled={isSavingPrescription}>
            <Save size={18} color="#fff" />
            <Text style={styles.printBtnText}>{isSavingPrescription ? 'Saving…' : 'Save to Patient Record'}</Text>
          </TouchableOpacity>
        </DetailModal>

        <DetailModal
          title="Prescription Reports"
          visible={activeModal === 'prescriptionHistory'}
          onClose={() => setActiveModal(null)}
        >
          {prescriptionHistory.length === 0 ? (
            <Text style={styles.emptyText}>No saved prescription reports yet.</Text>
          ) : (
            prescriptionHistory.map((rx) => (
              <View key={rx.id} style={styles.modalCard}>
                <View style={styles.modalCardHeader}>
                  <Text style={styles.modalDate}>
                    {rx.createdAt ? new Date(rx.createdAt).toLocaleString() : 'Saved'}
                  </Text>
                  <Text style={styles.modalType}>RX</Text>
                </View>
                {rx.doctorName ? <Text style={styles.modalSubText}>Doctor: {rx.doctorName}</Text> : null}
                <Text style={styles.modalNote}>{rx.bodyText}</Text>
              </View>
            ))
          )}
        </DetailModal>

      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#eff6ff',
    overflow: 'hidden',
  },
  safeArea: {
    flex: 1,
    minHeight: 0,
  },
  errorText: {
    textAlign: 'center',
    marginTop: 20,
    color: '#64748b',
  },
  // HEADER
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    height: 56,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarTiny: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: '#f1f5f9',
    alignItems: 'center', justifyContent: 'center',
  },
  headerName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  headerBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  headerBadgeText: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  infoPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f8fafc', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  infoPillText: { fontSize: 11, color: '#64748b', fontWeight: '500' },
  statusTag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusTagText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },

  // DASHBOARD LAYOUT — single page, no scroll; clean grid, no overlapping
  dashboard: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row',
    padding: 10,
    gap: 10,
  },
  paneLeft: {
    flex: 0.26,
    minWidth: 0,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  paneCenter: {
    flex: 0.48,
    minWidth: 0,
    minHeight: 0,
    gap: 10,
  },
  paneRight: {
    flex: 0.26,
    minWidth: 0,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  paneHeader: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fafbfc',
  },
  paneHeaderNoBorder: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paneTitle: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 },
  paneBody: { flex: 1, padding: 12, minHeight: 0 },
  paneBodyScroll: { paddingBottom: 16 },
  sectionSpacer: { height: 10 },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 8 },
  label: { fontSize: 11, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 },
  section: { marginBottom: 0 },
  sectionFill: { flex: 1, minHeight: 0 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  linkText: { fontSize: 11, color: '#2563eb', fontWeight: '600' },
  cardSimple: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardFill: { flex: 1, minHeight: 0 },
  cardSimpleCompact: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  cardSimpleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  financeTotal: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginBottom: 4 },
  financeMeta: { fontSize: 10, color: '#64748b', marginBottom: 8, lineHeight: 14 },
  finRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
    gap: 8,
  },
  finDate: { fontSize: 10, color: '#64748b', flex: 1 },
  finAmt: { fontSize: 10, fontWeight: '600', color: '#334155' },
  rxRow: {
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 2,
  },
  rxDate: { fontSize: 9, color: '#64748b', fontWeight: '600' },
  rxPreview: { fontSize: 10, color: '#334155', lineHeight: 14 },
  medRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  medName: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '500',
  },
  medDose: {
    fontSize: 12,
    color: '#64748b',
  },
  medFooter: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  linkTextSmall: {
    fontSize: 11,
    color: '#2563eb',
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  refillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#3b82f6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  refillBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },

  // FLAGS
  flagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flagChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  flagText: { fontSize: 11, fontWeight: '600' },

  // WRITE PRESCRIPTION BUTTON
  writePrescriptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 4,
  },
  writePrescriptionBtnText: { fontSize: 14, fontWeight: '600', color: '#fff' },

  // PRESCRIPTION SCHEDULE (legacy, kept for dailySchedule if used elsewhere)
  scheduleList: { paddingLeft: 4 },
  scheduleItem: { flexDirection: 'row', gap: 8, marginBottom: 0 },
  timeColumn: { width: 40, alignItems: 'flex-end', paddingTop: 2 },
  scheduleTime: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  scheduleLine: { width: 12, alignItems: 'center', borderLeftWidth: 1, borderLeftColor: '#e2e8f0', marginLeft: 6 },
  scheduleDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, position: 'absolute', left: -5.5, top: 4, alignItems: 'center', justifyContent: 'center' },
  scheduleCard: { flex: 1, backgroundColor: '#f8fafc', padding: 8, borderRadius: 8, marginBottom: 12 },
  scheduleMed: { fontSize: 13, fontWeight: '600', color: '#334155' },
  scheduleDose: { fontSize: 11, color: '#64748b' },

  // TREATMENT CARD
  treatmentCard: {
    flex: 0.45, backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', overflow: 'hidden'
  },
  treatmentContent: { flex: 1, minHeight: 0, flexDirection: 'row', padding: 12, paddingTop: 0 },
  treatmentList: { flex: 1, minHeight: 0, gap: 8 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sessionText: { fontSize: 13, color: '#64748b', fontWeight: '500' },
  textCompleted: { color: '#334155', textDecorationLine: 'line-through' },
  textNext: { color: '#0f172a', fontWeight: '700' },
  nextBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  nextBadgeText: { fontSize: 10, color: '#2563eb', fontWeight: '600' },
  progressCircleContainer: { justifyContent: 'center', alignItems: 'center', paddingLeft: 16 },
  progressCircle: { width: 80, height: 80, borderRadius: 40, borderWidth: 6, borderColor: '#3b82f6', alignItems: 'center', justifyContent: 'center', borderRightColor: '#e2e8f0' },
  progressPercent: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  progressLabel: { fontSize: 10, color: '#64748b', fontWeight: '600' },

  activeVisitCard: {
    flex: 0.55,
    minHeight: 0,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  dateTag: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  dateTagText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  visitContentScroll: { flex: 1, paddingHorizontal: 16 },
  visitMain: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  visitSub: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 4 },
  visitBody: { fontSize: 12, color: '#64748b', lineHeight: 16 },
  actionRow: { flexDirection: 'row', padding: 12, gap: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  primaryBtn: { flex: 1, backgroundColor: '#2563eb', height: 40, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  secondaryBtn: { width: 80, backgroundColor: '#f1f5f9', height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { color: '#475569', fontWeight: '600', fontSize: 13 },
  consultSummaryCard: {
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 2,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    backgroundColor: '#f8fafc',
  },
  consultSummaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  consultSummaryTitle: { fontSize: 12, fontWeight: '700', color: '#334155' },
  consultSummaryBody: { gap: 4 },
  consultSummaryDate: { fontSize: 10, color: '#64748b', fontWeight: '600' },
  consultSummaryText: { fontSize: 12, color: '#0f172a', lineHeight: 17 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#94a3b8' },

  // VITALS COMPACT
  vitalsCompact: { gap: 8 },
  vitalRow: { flexDirection: 'row', gap: 8 },
  vitalCell: { flex: 1, backgroundColor: '#f8fafc', padding: 8, borderRadius: 8 },
  vitalLabelShort: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  vitalValueShort: { fontSize: 16, fontWeight: '700', color: '#0f172a' },

  // REPORTS COMPACT
  reportList: { gap: 8 },
  reportRowCompact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8, backgroundColor: '#f8fafc', borderRadius: 8 },
  reportName: { fontSize: 13, fontWeight: '600', color: '#334155' },
  reportDate: { fontSize: 11, color: '#94a3b8' },
  statusBadgeSmall: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusTextSmall: { fontSize: 9, fontWeight: '700', color: '#fff' },
  moreBtn: { marginTop: 8, alignItems: 'center' },
  moreBtnText: { fontSize: 12, color: '#64748b', fontWeight: '500' },
  uploadReportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  uploadReportBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  pipelineSummaryCard: {
    marginBottom: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
  },
  pipelineSummaryTitle: { fontSize: 12, fontWeight: '700', color: '#1e40af', marginBottom: 4 },
  pipelineSummarySteps: { fontSize: 10, color: '#64748b', marginBottom: 6 },
  pipelineSummaryRisk: { fontSize: 12, fontWeight: '600', color: '#0f172a' },
  uploadPreview: { width: '100%', height: 200, marginVertical: 12, borderRadius: 8, backgroundColor: '#f1f5f9' },
  uploadActionsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  secondaryBtnWide: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ocrTable: { marginTop: 8, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, overflow: 'hidden' },
  ocrTableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingVertical: 8, paddingHorizontal: 8 },
  ocrTableHeader: { backgroundColor: '#f8fafc' },
  ocrHeaderText: { fontWeight: '700', color: '#64748b', fontSize: 10 },
  ocrCell: { flex: 1, fontSize: 11, color: '#334155' },
  ocrCellName: { flex: 1.4 },

  // MODALS
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 40 },
  modalContent: { width: '100%', maxWidth: 720, maxHeight: '88%', backgroundColor: '#f8fafc', borderRadius: 16, overflow: 'hidden', elevation: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  closeButton: { padding: 4 },
  modalScroll: { padding: 16, backgroundColor: '#f8fafc' },
  ocrReportListCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e8edf4',
  },
  ocrReportListTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ocrReportListIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ocrRiskSnippet: { fontSize: 11, fontWeight: '700', marginTop: 8 },
  ocrCompSnippet: { fontSize: 11, fontWeight: '600', marginTop: 4, color: '#7c3aed' },
  modalListItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  modalListText: { fontSize: 16, color: '#334155', fontWeight: '500' },
  // Prescription modal: Current Medications chips + text area
  medChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  medChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  medChipText: { fontSize: 13, color: '#1e40af', fontWeight: '600' },
  prescriptionDropZone: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    backgroundColor: '#fafafa',
    padding: 12,
  },
  prescriptionInput: {
    fontSize: 14,
    color: '#0f172a',
    padding: 0,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  suggestionsBox: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#fff',
    maxHeight: 200,
  },
  suggestionsScroll: { maxHeight: 200 },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  suggestionText: { fontSize: 14, color: '#334155', fontWeight: '500' },
  dosageBar: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  dosageLabel: { fontSize: 12, fontWeight: '600', color: '#1e40af', marginBottom: 8 },
  dosageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dosageInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dosageAddBtn: { backgroundColor: '#2563eb', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  dosageAddBtnText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  dosageSkipBtn: { backgroundColor: '#f1f5f9', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  dosageSkipBtnText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0f172a',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 16,
  },
  savePrescriptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16a34a',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 10,
  },
  printBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  voiceControls: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  voiceBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  voiceBtnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  voiceBtnText: { color: '#0f172a', fontWeight: '700', fontSize: 12 },
  voiceBtnDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#dc2626',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  voiceBtnDangerText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  voiceError: { marginTop: 8, color: '#b91c1c', fontSize: 12, fontWeight: '600' },
  voiceMeta: { marginTop: 6, color: '#64748b', fontSize: 11 },
  consultInputBox: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  consultField: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  consultFieldMulti: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  keywordText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  recordingLiveText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  modalCard: { marginBottom: 12, padding: 12, backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  modalCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  modalDate: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  modalType: { fontSize: 13, color: '#2563eb', fontWeight: '700' },
  modalMainText: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  modalSubText: { fontSize: 13, color: '#334155', marginBottom: 6, fontStyle: 'italic' },
  modalNote: { fontSize: 13, color: '#475569', lineHeight: 18 },
  labTrendHint: { fontSize: 11, color: '#64748b', marginTop: 6, fontStyle: 'italic' },

  // LAB TRENDS
  metricSelector: { marginVertical: 8 },
  metricChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  metricChipActive: {
    backgroundColor: '#3b82f6',
    borderColor: '#2563eb',
  },
  metricChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  metricChipTextActive: {
    color: '#fff',
  },
  chartContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 8,
  },
  reportRowCompactWrapper: {
    backgroundColor: 'transparent',
  },
  reportRowExpanded: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3b82f633',
    paddingBottom: 12,
    overflow: 'hidden',
    shadowColor: '#3b82f6',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 8,
  },
  inlineTrendContainer: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
});
