import { StyleSheet, Text, View, TouchableOpacity, ScrollView, TextInput, Platform, ActivityIndicator, Image, Alert, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, Stack, router, useSegments } from 'expo-router';
import { Audio } from 'expo-av';
import Svg, { Polyline, Circle as SvgCircle, G, Text as SvgText, Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import {
  User,
  Pill,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  FileText,
  TrendingUp,
  TrendingDown,
  Mic,
  Pause,
  Square,
  Save,
  Upload,
  PenSquare,
  History,
  Play,
  Sparkles,
  MoreVertical,
  CalendarCheck,
  FlaskConical,
  Filter,
} from 'lucide-react-native';
import { cp } from '@/constants/carepulse-theme';
import * as ImagePicker from 'expo-image-picker';
import { useUser } from '@/contexts/user-context';
import { DetailModal } from '@/components/DetailModal';
import { PrescriptionModal } from '@/components/PrescriptionModal';
import { useState, useRef, useEffect, useMemo } from 'react';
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
import { formatGender, formatVisitNotes } from '@/utils/visit-display';
import {
  PATIENT_DETAIL_DEMO_MODE,
  DEMO_PATIENT_DISPLAY_NAME,
  DEMO_CONSULTATION_REPORTS,
  DEMO_MEDICAL_REPORTS,
  DEMO_VITALS,
} from '@/constants/patient-detail-demo';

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

function parseMedLine(med: string): { name: string; dose: string } {
  const dash = med.indexOf(' - ');
  if (dash >= 0) {
    return { name: med.slice(0, dash).trim(), dose: med.slice(dash + 3).trim() };
  }
  return { name: med, dose: '' };
}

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
  const segments = useSegments();
  const underDoctorTabs = segments[0] === '(tabs)';
  const { width: screenWidth } = useWindowDimensions();
  const isWide = screenWidth >= 1024;
  const { userName, userId } = useUser();
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedLabReport, setSelectedLabReport] = useState<LabReport | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [patientVisits, setPatientVisits] = useState<Visit[]>([]);
  const [patientReports, setPatientReports] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [prescriptionPrefill, setPrescriptionPrefill] = useState('');
  const [prescriptionSessionKey, setPrescriptionSessionKey] = useState(0);
  const [prescriptionHistory, setPrescriptionHistory] = useState<Prescription[]>([]);
  const [consultationHistory, setConsultationHistory] = useState<ConsultationReportRecord[]>([]);
  const [consultationTranscript, setConsultationTranscript] = useState('');
  const [consultationKeywords, setConsultationKeywords] = useState<string[]>([]);
  const [consultationReport, setConsultationReport] =
    useState<ConsultationStructuredReport>(EMPTY_CONSULTATION_REPORT);
  const recordingRef = useRef<unknown>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');
  const [isSavingConsultation, setIsSavingConsultation] = useState(false);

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

  const latestVisit = useMemo(() => patientVisits[0], [patientVisits]);

  const displayConsultations =
    PATIENT_DETAIL_DEMO_MODE && consultationHistory.length === 0
      ? DEMO_CONSULTATION_REPORTS
      : consultationHistory;

  const displayMedicalReports =
    PATIENT_DETAIL_DEMO_MODE && medicalReports.length === 0
      ? DEMO_MEDICAL_REPORTS
      : medicalReports;

  const displayVitals = useMemo(() => {
    const bp = latestVisit?.vitalSigns?.bloodPressure;
    const hr = latestVisit?.vitalSigns?.heartRate;
    const missingBp = !bp || bp === '—' || bp === '-';
    const missingHr = hr == null || Number(hr) === 0;
    if (PATIENT_DETAIL_DEMO_MODE && (missingBp || missingHr)) {
      return {
        bloodPressure: missingBp ? DEMO_VITALS.bloodPressure : String(bp),
        heartRate: missingHr ? DEMO_VITALS.heartRate : hr,
        heartRateAlert: false,
      };
    }
    return {
      bloodPressure: bp || '—',
      heartRate: hr ?? '—',
      heartRateAlert: missingHr,
    };
  }, [latestVisit]);

  const latestPipelineReport = displayMedicalReports[0];
  const latestPred = latestPipelineReport?.prediabetes_risk as {
    risk_category?: string;
    risk_probability?: number | string;
  } | undefined;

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

  const openPrescriptionModal = (prefill = '') => {
    setPrescriptionPrefill(prefill);
    setPrescriptionSessionKey((k) => k + 1);
    setActiveModal('prescription');
  };

  const closePrescriptionModal = () => {
    setPrescriptionPrefill('');
    setActiveModal(null);
  };

  const openRefillPrescription = () => {
    const meds = patient.currentMedications;
    if (meds.length === 0) {
      Alert.alert('No medications', 'This patient has no current medications to refill.');
      return;
    }
    openPrescriptionModal(meds.join('\n'));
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

  const primaryMed = patient.currentMedications[0];
  const primaryMedParsed = primaryMed ? parseMedLine(primaryMed) : null;
  const displayPatientName = PATIENT_DETAIL_DEMO_MODE ? DEMO_PATIENT_DISPLAY_NAME : patient.name;

  const pageBody = (
    <>
          {/* Patient profile header */}
          <View style={styles.profileHeader}>
            <View style={styles.profileHeaderLeft}>
              <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
                <ChevronLeft size={22} color={cp.onSurfaceVariant} />
              </TouchableOpacity>
              <View style={styles.profileAvatar}>
                <User size={26} color={cp.primaryContainer} />
              </View>
              <View style={styles.profileMeta}>
                <Text style={styles.profileName}>{displayPatientName}</Text>
                <Text style={styles.profileSub}>
                  {patient.age} yrs · {formatGender(patient.gender)}
                </Text>
                {(patient.allergies.length > 0 || patient.chronicDiseases.length > 0) && isWide && (
                  <View style={styles.flagsRow}>
                    {patient.allergies.length > 0 && (
                      <View style={[styles.flagChip, styles.flagChipDanger]}>
                        <Text style={styles.flagTextDanger}>Allergies ({patient.allergies.length})</Text>
                      </View>
                    )}
                    {patient.chronicDiseases.length > 0 && (
                      <View style={[styles.flagChip, styles.flagChipInfo]}>
                        <Text style={styles.flagTextInfo}>Chronic ({patient.chronicDiseases.length})</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>
            <View style={styles.profileHeaderRight}>
              <View style={styles.contactBlock}>
                <Text style={styles.contactLabel}>Primary Contact</Text>
                <Text style={styles.contactValue}>{patient.phone}</Text>
              </View>
              <TouchableOpacity style={styles.profileMoreBtn} onPress={() => setActiveModal('history')}>
                <MoreVertical size={20} color={cp.primaryContainer} />
              </TouchableOpacity>
            </View>
          </View>

          {/* 3-column grid */}
          <View style={[styles.dashboard, !isWide && styles.dashboardStacked]}>
            {/* LEFT — Care & Prescriptions */}
            <View style={[styles.tonalCard, styles.colLeft, styles.colFill, !isWide && styles.colFull]}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitle}>Care & Prescriptions</Text>
                <Pill size={16} color={cp.onSurfaceVariant} />
              </View>

              <TouchableOpacity style={styles.writePrescriptionBtn} onPress={() => openPrescriptionModal()}>
                <PenSquare size={16} color={cp.onPrimary} />
                <Text style={styles.writePrescriptionBtnText}>Write Prescription</Text>
              </TouchableOpacity>

              <View style={styles.medSection}>
                <View style={styles.sectionLabelRow}>
                  <Text style={styles.sectionLabel}>
                    Current Medications ({patient.currentMedications.length})
                  </Text>
                  <TouchableOpacity onPress={() => setActiveModal('meds')}>
                    <Text style={styles.linkBold}>View all</Text>
                  </TouchableOpacity>
                </View>

                {primaryMedParsed ? (
                  <TouchableOpacity style={styles.medHighlightCard} onPress={() => setActiveModal('meds')}>
                    <View style={styles.medHighlightLeft}>
                      <Pill size={16} color={cp.primaryContainer} />
                      <View style={styles.medHighlightText}>
                        <Text style={styles.medHighlightName} numberOfLines={1}>
                          {primaryMedParsed.name}
                        </Text>
                        <Text style={styles.medHighlightDose} numberOfLines={1}>
                          {primaryMedParsed.dose || 'As directed'}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={14} color={cp.outlineVariant} />
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.emptyInline}>No medications on file.</Text>
                )}

                {patient.currentMedications.length > 1 && (
                  <TouchableOpacity style={styles.refillLink} onPress={openRefillPrescription}>
                    <RotateCcw size={11} color={cp.primaryContainer} />
                    <Text style={styles.linkBold}>Refill all</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.rxHistorySection}>
                <View style={styles.rxHistoryTitleRow}>
                  <History size={13} color={cp.onSurfaceVariant} />
                  <Text style={styles.sectionLabel}>Prescription Reports</Text>
                </View>
                <ScrollView style={styles.colScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  {prescriptionHistory.length > 0 ? (
                    <>
                      {prescriptionHistory.slice(0, 2).map((rx) => (
                        <View key={rx.id} style={styles.rxHistoryItem}>
                          <Text style={styles.rxHistoryDate} numberOfLines={1}>
                            {rx.createdAt ? new Date(rx.createdAt).toLocaleString() : 'Saved'}
                          </Text>
                          <Text style={styles.rxHistoryBody} numberOfLines={1}>
                            {rx.bodyText.split('\n')[0]}
                          </Text>
                        </View>
                      ))}
                      <TouchableOpacity onPress={() => setActiveModal('prescriptionHistory')}>
                        <Text style={styles.rxHistoryLink}>View all saved prescriptions</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <Text style={styles.emptyInline}>No saved prescription reports yet.</Text>
                  )}
                </ScrollView>
              </View>
            </View>

            {/* CENTER — Visit + Consultation */}
            <View style={[styles.colCenter, styles.colFill, !isWide && styles.colFull]}>
              <View style={styles.visitCard}>
                <View style={styles.visitCardHeader}>
                  <View style={styles.visitHeaderText}>
                    <Text style={styles.visitEyebrow}>Latest Visit</Text>
                    <Text style={styles.visitHeadline} numberOfLines={2}>
                      {latestVisit
                        ? latestVisit.chiefComplaint
                        : 'Scheduled appointment — '}
                      {!latestVisit && (
                        <Text style={styles.visitHeadlineAccent}>pending consultation</Text>
                      )}
                    </Text>
                  </View>
                  <View style={styles.datePill}>
                    <Text style={styles.datePillText}>
                      {latestVisit
                        ? new Date(latestVisit.date).toLocaleDateString()
                        : patient.lastVisit
                          ? new Date(patient.lastVisit).toLocaleDateString()
                          : 'N/A'}
                    </Text>
                  </View>
                </View>

                <View style={styles.visitBody}>
                  <View style={styles.visitIconRow}>
                    <View style={styles.visitIconCircle}>
                      <CalendarCheck size={20} color={cp.primaryContainer} />
                    </View>
                    <View style={styles.visitIconContent}>
                      {latestVisit ? (
                        <>
                          <Text style={styles.visitDx} numberOfLines={1}>
                            Dx: {latestVisit.diagnosis === 'Pending' ? 'Pending evaluation' : (latestVisit.diagnosis || 'Pending evaluation')}
                          </Text>
                          <Text style={styles.visitNotes} numberOfLines={3}>
                            {formatVisitNotes(latestVisit.notes)}
                          </Text>
                        </>
                      ) : (
                        <Text style={styles.visitNotes} numberOfLines={2}>
                          No visit recorded yet. Start a consultation to document this encounter.
                        </Text>
                      )}
                    </View>
                  </View>
                </View>

                <View style={styles.visitActions}>
                  <TouchableOpacity style={styles.startConsultBtn} onPress={openConsultationModal}>
                    <Play size={14} color={cp.onPrimary} />
                    <Text style={styles.startConsultBtnText}>Start Consultation</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.historyBtn} onPress={() => setActiveModal('visits')}>
                    <Text style={styles.historyBtnText}>History</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.tonalCard, styles.consultCard]}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>Consultation Reports</Text>
                  <TouchableOpacity onPress={() => setActiveModal('consultationHistory')}>
                    <Text style={styles.linkBold}>View all</Text>
                  </TouchableOpacity>
                </View>
                {displayConsultations.length > 0 ? (
                  <View style={styles.consultPreviewList}>
                    {displayConsultations.slice(0, 2).map((consult) => (
                      <View key={consult.id} style={styles.consultPreview}>
                        <Text style={styles.rxHistoryDate} numberOfLines={1}>
                          {consult.createdAt
                            ? new Date(consult.createdAt).toLocaleString()
                            : 'Saved'}
                        </Text>
                        <Text style={styles.consultPreviewTitle} numberOfLines={1}>
                          {consult.report?.chief_complaint || 'Consultation report'}
                        </Text>
                        <Text style={styles.consultPreviewText} numberOfLines={2}>
                          {consult.report?.impression ||
                            consult.transcript ||
                            'No summary'}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyDashed}>
                    <FileText size={24} color={cp.outlineVariant} />
                    <Text style={styles.emptyDashedText}>No consultation reports yet.</Text>
                  </View>
                )}
              </View>
            </View>

            {/* RIGHT — Clinical AI & Labs */}
            <View style={[styles.tonalCard, styles.colRight, styles.colFill, !isWide && styles.colFull]}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitle}>Clinical AI & Labs</Text>
                <View style={styles.sparkleBadge}>
                  <Sparkles size={12} color={cp.onPrimary} />
                </View>
              </View>

              <TouchableOpacity
                style={styles.analyzeBtn}
                onPress={() => {
                  setUploadImageUri(null);
                  setActiveModal('uploadReport');
                }}
              >
                <TrendingUp size={14} color={cp.onPrimary} />
                <Text style={styles.analyzeBtnText}>Analyze report</Text>
              </TouchableOpacity>

              {(lastPipelineResult || latestPipelineReport) && (
                <TouchableOpacity
                  style={styles.pipelineSummaryCard}
                  onPress={() => latestPipelineReport && openOcrReport(latestPipelineReport)}
                >
                  <Text style={styles.pipelineSummaryTitle} numberOfLines={1}>Latest clinical AI run</Text>
                  {latestPred ? (
                    <Text style={styles.pipelineSummaryRisk} numberOfLines={1}>
                      Prediabetes: {latestPred.risk_category} ({latestPred.risk_probability})
                    </Text>
                  ) : (
                    <Text style={styles.pipelineSummaryRisk} numberOfLines={1}>Tap to view analysis</Text>
                  )}
                </TouchableOpacity>
              )}

              <View style={styles.vitalsGrid}>
                <View style={styles.vitalCard}>
                  <Text style={styles.vitalLabel}>BP</Text>
                  <Text style={styles.vitalValue}>
                    {displayVitals.bloodPressure}
                  </Text>
                </View>
                <View style={[styles.vitalCard, displayVitals.heartRateAlert && styles.vitalCardAlert]}>
                  <Text style={[styles.vitalLabel, displayVitals.heartRateAlert && styles.vitalLabelAlert]}>HR</Text>
                  <Text style={[styles.vitalValue, displayVitals.heartRateAlert && styles.vitalValueAlert]}>
                    {displayVitals.heartRate}
                  </Text>
                </View>
              </View>

              <View style={styles.reportsSection}>
                <View style={styles.sectionLabelRow}>
                  <Text style={styles.sectionLabel}>Recent Reports</Text>
                  <Filter size={13} color={cp.onSurfaceVariant} />
                </View>
                <ScrollView style={styles.colScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
                  <View style={styles.reportList}>
                    {displayMedicalReports.slice(0, 2).map((report) => (
                      <TouchableOpacity
                        key={`ocr-${report.id}`}
                        style={styles.reportListItem}
                        onPress={() => openOcrReport(report)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.reportListIcon}>
                          <FlaskConical size={14} color={cp.primaryContainer} />
                        </View>
                        <View style={styles.reportListText}>
                          <Text style={styles.reportListName} numberOfLines={1}>
                            {ocrReportTitle(report)}
                          </Text>
                          <Text style={styles.reportListDate} numberOfLines={1}>
                            {new Date(ocrReportDate(report)).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                    {patientReports.slice(0, 1).map((report) => (
                      <TouchableOpacity
                        key={report.id}
                        style={styles.reportListItem}
                        onPress={() => {
                          if (report.type === 'lab') {
                            setSelectedLabReport(report);
                            setActiveModal('labTrend');
                          } else {
                            setActiveModal('reports');
                          }
                        }}
                      >
                        <View style={styles.reportListIcon}>
                          <FileText size={14} color={cp.primaryContainer} />
                        </View>
                        <View style={styles.reportListText}>
                          <Text style={styles.reportListName} numberOfLines={1}>{report.title}</Text>
                          <Text style={styles.reportListDate} numberOfLines={1}>
                            {new Date(report.date).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                    {displayMedicalReports.length === 0 && patientReports.length === 0 && (
                      <Text style={styles.emptyInline}>No reports yet.</Text>
                    )}
                  </View>
                </ScrollView>
                <TouchableOpacity style={styles.viewAllReportsBtn} onPress={() => setActiveModal('reports')}>
                  <Text style={styles.linkBold}>View all reports</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
    </>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={underDoctorTabs ? ['bottom'] : ['top', 'bottom']}>
        {isWide ? (
          <View style={[styles.pageScroll, styles.pageContent, styles.pageContentWide]}>{pageBody}</View>
        ) : (
          <ScrollView
            style={styles.pageScroll}
            contentContainerStyle={styles.pageContent}
            showsVerticalScrollIndicator={false}
          >
            {pageBody}
          </ScrollView>
        )}

        {/* MODALS (Kept same as before) */}
        <DetailModal title="Medications" visible={activeModal === 'meds'} onClose={() => setActiveModal(null)}>
          {patient.currentMedications.length === 0 ? (
            <Text style={styles.emptyText}>No current medications on file. Use Write Prescription to add medications.</Text>
          ) : (
            patient.currentMedications.map((med, i) => (
              <View key={i} style={styles.modalListItem}>
                <Pill size={20} color="#64748b" />
                <Text style={styles.modalListText}>{med}</Text>
              </View>
            ))
          )}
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
              {report.type === 'lab' && <Text style={styles.labTrendHint}>Tap to view details</Text>}
            </TouchableOpacity>
          ))}
        </DetailModal>

        <DetailModal
          title={selectedLabReport ? `${selectedLabReport.title} – Details` : 'Lab Report'}
          visible={activeModal === 'labTrend'}
          onClose={() => { setActiveModal(null); setSelectedLabReport(null); }}
        >
          {selectedLabReport && (
            <>
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalDate}>{new Date(selectedLabReport.date).toLocaleDateString()}</Text>
                <View style={[styles.statusTag, { backgroundColor: getStatusColor(selectedLabReport.status) }]}>
                  <Text style={styles.statusTagText}>{selectedLabReport.status}</Text>
                </View>
              </View>
              {selectedLabReport.results ? (
                <Text style={styles.modalNote}>{selectedLabReport.results}</Text>
              ) : (
                <Text style={styles.modalNote}>No result text recorded for this report.</Text>
              )}
              <Text style={styles.modalNote}>
                Trend charts appear when multiple lab reports with the same tests are uploaded over time.
              </Text>
            </>
          )}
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
          {displayConsultations.length === 0 ? (
            <Text style={styles.emptyText}>No consultation report saved yet.</Text>
          ) : (
            displayConsultations.map((c) => (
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

        <PrescriptionModal
          key={prescriptionSessionKey}
          visible={activeModal === 'prescription'}
          onClose={closePrescriptionModal}
          patient={patient}
          userName={userName}
          userId={userId}
          initialText={prescriptionPrefill}
          onSaved={(saved, updatedMedications) => {
            setPrescriptionHistory((prev) => [saved, ...prev]);
            setPatient((prev) => (prev ? { ...prev, currentMedications: updatedMedications } : prev));
            setPrescriptionPrefill('');
          }}
        />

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
    backgroundColor: cp.background,
    overflow: 'hidden',
  },
  safeArea: {
    flex: 1,
    minHeight: 0,
  },
  pageScroll: { flex: 1, minHeight: 0 },
  pageContent: {
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 14,
    gap: 14,
  },
  pageContentWide: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'flex-start',
  },
  colScroll: { flex: 1, minHeight: 0 },
  colFill: { flex: 1, minHeight: 0 },
  errorText: {
    textAlign: 'center',
    marginTop: 20,
    color: cp.onSurfaceVariant,
  },

  // Profile header
  profileHeader: {
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexShrink: 0,
  },
  profileHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  profileHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
    backgroundColor: cp.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cp.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileMeta: { flex: 1, minWidth: 0 },
  profileName: {
    fontSize: 19,
    fontWeight: '700',
    color: cp.onSurface,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  profileSub: { fontSize: 13, color: cp.onSurfaceVariant, letterSpacing: 0.1 },
  contactBlock: { alignItems: 'flex-end' },
  contactLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: cp.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  contactValue: { fontSize: 14, fontWeight: '700', color: cp.onSurface },
  profileMoreBtn: {
    padding: 8,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
    borderRadius: 10,
  },

  // Grid
  dashboard: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 0,
    alignItems: 'stretch',
  },
  dashboardStacked: { flexDirection: 'column', flex: 0 },
  colLeft: { flex: 3, minWidth: 0 },
  colCenter: { flex: 6, minWidth: 0, gap: 14 },
  colRight: { flex: 3, minWidth: 0 },
  colFull: { flex: undefined, width: '100%' as const, minHeight: 200 },

  tonalCard: {
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    padding: 16,
    gap: 12,
    minHeight: 0,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: cp.onSurface,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: cp.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  linkBold: {
    fontSize: 11,
    fontWeight: '700',
    color: cp.primaryContainer,
  },
  emptyInline: { fontSize: 13, color: cp.onSurfaceVariant },

  writePrescriptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: cp.primary,
    paddingVertical: 10,
    borderRadius: 10,
    flexShrink: 0,
  },
  writePrescriptionBtnText: { fontSize: 13, fontWeight: '700', color: cp.onPrimary },

  medSection: { gap: 6, flexShrink: 0 },
  medHighlightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.primaryContainer,
    backgroundColor: cp.surfaceContainerLow,
  },
  medHighlightLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  medHighlightText: { flex: 1, minWidth: 0 },
  medHighlightName: { fontSize: 13, fontWeight: '700', color: cp.onSurface },
  medHighlightDose: { fontSize: 10, color: cp.onSurfaceVariant, marginTop: 1 },
  refillLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },

  rxHistorySection: {
    flex: 1,
    minHeight: 0,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: cp.outlineVariant,
    gap: 6,
  },
  rxHistoryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rxHistoryItem: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: cp.background,
    marginBottom: 4,
  },
  rxHistoryDate: { fontSize: 11, color: cp.onSurfaceVariant, marginBottom: 2 },
  rxHistoryBody: { fontSize: 13, fontWeight: '600', color: cp.onSurface },
  rxHistoryLink: {
    fontSize: 11,
    fontWeight: '700',
    color: cp.primaryContainer,
    textAlign: 'center',
    marginTop: 4,
  },

  visitCard: {
    flexShrink: 0,
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    borderLeftWidth: 4,
    borderLeftColor: cp.primaryContainer,
    overflow: 'hidden',
  },
  visitCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: cp.outlineVariant,
    gap: 12,
    flexShrink: 0,
  },
  visitHeaderText: { flex: 1, minWidth: 0 },
  visitEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: cp.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  visitHeadline: { fontSize: 15, fontWeight: '700', color: cp.onSurface, lineHeight: 22 },
  visitHeadlineAccent: { color: cp.primaryContainer },
  datePill: {
    backgroundColor: cp.surfaceContainer,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  datePillText: { fontSize: 12, fontWeight: '700', color: cp.onSurfaceVariant },
  visitBody: { paddingHorizontal: 18, paddingVertical: 16, flexShrink: 0 },
  visitIconRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  visitIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cp.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visitIconContent: { flex: 1, minWidth: 0 },
  visitDx: { fontSize: 13, fontWeight: '600', color: cp.onSurface, marginBottom: 6 },
  visitNotes: { fontSize: 13, color: cp.onSurfaceVariant, lineHeight: 21 },
  visitActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: cp.outlineVariant,
    backgroundColor: cp.surfaceContainerLow,
    flexShrink: 0,
  },
  startConsultBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: cp.primaryContainer,
    paddingVertical: 10,
    borderRadius: 10,
  },
  startConsultBtnText: { fontSize: 12, fontWeight: '700', color: cp.onPrimary },
  historyBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
    backgroundColor: cp.surfaceContainerLowest,
    justifyContent: 'center',
  },
  historyBtnText: { fontSize: 12, fontWeight: '700', color: cp.onSurfaceVariant },

  consultCard: { flex: 1, minHeight: 0, padding: 14, gap: 12 },
  consultPreviewList: { gap: 10 },
  consultPreview: {
    gap: 4,
    padding: 10,
    borderRadius: 10,
    backgroundColor: cp.surfaceContainerLow,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
  },
  consultPreviewTitle: { fontSize: 12, fontWeight: '700', color: cp.onSurface },
  consultPreviewText: { fontSize: 13, color: cp.onSurfaceVariant, lineHeight: 20 },
  emptyDashed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: cp.outlineVariant,
    borderRadius: 12,
    backgroundColor: cp.background,
    gap: 6,
  },
  emptyDashedText: { fontSize: 11, color: cp.onSurfaceVariant },

  sparkleBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#996100',
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#006a61',
    paddingVertical: 9,
    borderRadius: 10,
    flexShrink: 0,
  },
  analyzeBtnText: { fontSize: 12, fontWeight: '700', color: cp.onPrimary },

  vitalsGrid: { flexDirection: 'row', gap: 8, flexShrink: 0 },
  vitalCard: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
    backgroundColor: cp.surfaceContainerLow,
  },
  vitalCardAlert: {
    backgroundColor: '#ffdad6',
    borderColor: 'rgba(186, 26, 26, 0.2)',
  },
  vitalLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: cp.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  vitalLabelAlert: { color: '#93000a' },
  vitalValue: { fontSize: 16, fontWeight: '700', color: cp.onSurface, marginTop: 2 },
  vitalValueAlert: { color: cp.error },

  reportsSection: { flex: 1, minHeight: 0, gap: 4, marginTop: 2 },
  reportList: { gap: 2 },
  reportListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  reportListIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: cp.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportListText: { flex: 1, minWidth: 0 },
  reportListName: { fontSize: 13, fontWeight: '700', color: cp.onSurface },
  reportListDate: { fontSize: 11, color: cp.onSurfaceVariant, marginTop: 2 },
  viewAllReportsBtn: { alignItems: 'center', paddingVertical: 4, flexShrink: 0 },

  flagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  flagChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  flagChipDanger: { backgroundColor: '#fef2f2' },
  flagChipInfo: { backgroundColor: cp.surfaceContainerLow },
  flagTextDanger: { fontSize: 11, fontWeight: '600', color: '#b91c1c' },
  flagTextInfo: { fontSize: 11, fontWeight: '600', color: cp.primaryContainer },

  statusTag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusTagText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },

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

  emptyText: { color: '#94a3b8' },
  label: { fontSize: 11, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 },
  primaryBtn: { flex: 1, backgroundColor: '#2563eb', height: 36, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  primaryBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  secondaryBtn: { width: 72, backgroundColor: '#f1f5f9', height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { color: '#475569', fontWeight: '600', fontSize: 12 },
  reportRowCompact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8, backgroundColor: '#f8fafc', borderRadius: 8 },
  reportName: { fontSize: 13, fontWeight: '600', color: '#334155' },
  reportDate: { fontSize: 11, color: '#94a3b8' },
  statusBadgeSmall: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusTextSmall: { fontSize: 9, fontWeight: '700', color: '#fff' },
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
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    flexShrink: 0,
  },
  pipelineSummaryTitle: { fontSize: 11, fontWeight: '700', color: '#1e40af', marginBottom: 2 },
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
  medChipInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#fff',
    maxHeight: 200,
    zIndex: 50,
    elevation: 8,
    ...(Platform.OS === 'web' ? { boxShadow: '0 4px 12px rgba(15,23,42,0.12)' } : {}),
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
  prescriptionError: { color: '#b91c1c', fontSize: 12, fontWeight: '600', marginBottom: 10 },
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
