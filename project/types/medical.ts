export type PatientStatus = 'stable' | 'follow-up' | 'critical';

export type UserRole = 'doctor' | 'receptionist';

export interface StaffMember {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone?: string | null;
  specialty?: string | null;
}

export interface AuthSession {
  role: UserRole;
  userId: string;
  userName: string;
  identifier: string;
  phone?: string | null;
  specialty?: string | null;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email: string;
  insurance?: string;
  status: PatientStatus;
  assignedDoctorId?: string | null;
  lastVisit: string;
  chronicDiseases: string[];
  allergies: string[];
  currentMedications: string[];
  pastMedicalHistory: string[];
}

export interface VitalSigns {
  bloodPressure: string;
  heartRate: number;
  temperature: number;
  respiratoryRate: number;
  oxygenSaturation: number;
  weight: number;
  height: number;
  recordedAt: string;
}

export interface Visit {
  id: string;
  patientId: string;
  date: string;
  type: 'new' | 'follow-up';
  chiefComplaint: string;
  diagnosis: string;
  icdCode?: string;
  notes: string;
  doctorId: string;
  vitalSigns: VitalSigns;
}

export interface LabReport {
  id: string;
  patientId: string;
  type: 'lab' | 'imaging' | 'document';
  title: string;
  date: string;
  status: 'normal' | 'abnormal' | 'critical';
  results?: string;
  attachmentUrl?: string;
}

/** OCR-extracted lab report stored via POST /medical-reports/extract-and-store */
export interface MedicalReportTestLine {
  id: string;
  extractionId: string;
  lineIndex: number;
  testName: string;
  valueText?: string | null;
  valueNumeric?: number | null;
  unit?: string | null;
  referenceRangeText?: string | null;
  refLow?: number | null;
  refHigh?: number | null;
  statusFlag?: string | null;
  sectionName?: string | null;
}

export interface MedicalReportExtraction {
  id: string;
  patientId?: string | null;
  patientNameExtracted?: string | null;
  patientMatchScore?: number | null;
  sourceFilename?: string | null;
  sourceMime?: string;
  rawTextFull?: string | null;
  structuredJson?: Record<string, unknown> | null;
  ocrQualityScore?: number | null;
  reportDate?: string | null;
  facilityName?: string | null;
  additionalNotes?: string | null;
  extractionVersion?: string;
  createdAt?: string | null;
  test_lines: MedicalReportTestLine[];
  /** Structured clinical JSON from MedGemma (model features) */
  structured_features?: Record<string, unknown>;
  prediabetes_risk?: Record<string, unknown>;
  complications_risk?: Record<string, unknown>;
  shap_explanation?: Record<string, unknown>;
  progression_forecast?: Record<string, unknown>;
  pipeline?: string[];
}

/** One numeric lab value at a point in time — for trend graphs */
export interface LabValuePoint {
  patientId: string;
  metric: string;
  value: number;
  unit: string;
  date: string;
}

export type PaymentStatus = 'pending' | 'partial' | 'paid';

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  time: string;
  type: 'new' | 'follow-up' | 'surgery';
  status: 'scheduled' | 'completed' | 'cancelled';
  checkInStatus?: 'waiting' | 'late' | 'checked-in' | 'in-progress' | 'completed' | 'cancelled';
  doctorId: string;
  consultationFee?: number;
  amountPaid?: number;
  paymentStatus?: PaymentStatus;
  currency?: string;
}

export interface AppointmentExpense {
  id: string;
  appointmentId: string;
  description: string;
  amount: number;
  category?: string | null;
}

export interface PatientFinanceAppointmentRow {
  appointment: Appointment;
  expenses: AppointmentExpense[];
  expensesTotal: number;
  grandTotal: number;
  balanceDue: number;
}

export interface PatientFinanceSummary {
  patientId: string;
  patientName: string;
  currency: string;
  totalConsultationFees: number;
  totalExpenses: number;
  totalPaid: number;
  totalDue: number;
  appointments: PatientFinanceAppointmentRow[];
}

export interface FinanceOverviewRow {
  appointmentId: string;
  patientId: string;
  patientName: string;
  date: string;
  time: string;
  doctorId: string;
  consultationFee: number;
  amountPaid: number;
  expensesTotal: number;
  balanceDue: number;
  paymentStatus: string;
  currency: string;
}

export interface FinanceOverview {
  currency: string;
  totalCollected: number;
  totalOutstanding: number;
  appointmentCount: number;
  /** Amount collected (amountPaid) on appointments scheduled for today */
  revenueToday: number;
  /** Sum of amountPaid for appointments in the current ISO week (Mon–Sun) */
  revenueWeek: number;
  /** Sum of amountPaid for appointments in the current calendar month */
  revenueMonth: number;
  rows: FinanceOverviewRow[];
}

export interface Alert {
  id: string;
  type: 'lab' | 'follow-up' | 'risk' | 'general';
  severity: 'low' | 'medium' | 'high' | 'critical';
  patientId: string;
  patientName: string;
  message: string;
  date: string;
  read: boolean;
}

export interface StaffMessage {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  body: string;
  read: boolean;
  createdAt?: string;
}

export interface PatientMessage {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  senderRole: 'patient' | 'doctor';
  body: string;
  read: boolean;
  createdAt?: string;
}

export interface PatientThreadSummary {
  patientId: string;
  patientName: string;
  lastMessage: string;
  lastAt?: string;
  unreadCount: number;
}

export interface Prescription {
  id: string;
  patientId: string;
  doctorId?: string | null;
  doctorName?: string | null;
  bodyText: string;
  transcriptText?: string | null;
  medications: string[];
  notes?: string | null;
  instructions?: string | null;
  createdAt?: string | null;
}

export interface SpeechTranscriptionResult {
  transcript: string;
  medications: string[];
  notes: string;
  instructions: string;
  formattedText: string;
}

export interface ConsultationStructuredReport {
  chief_complaint: string;
  symptoms: string[];
  duration: string;
  medical_history: string[];
  medications: string[];
  doctor_notes: string;
  impression: string;
}

export interface ConsultationTranscriptionResult {
  transcript: string;
  report: ConsultationStructuredReport;
  highlighted_keywords: string[];
}

export interface ConsultationReportRecord {
  id: string;
  patientId: string;
  doctorId?: string | null;
  doctorName?: string | null;
  transcript?: string | null;
  report: ConsultationStructuredReport;
  createdAt?: string | null;
}

export interface PubMedArticle {
  pmid: string;
  title: string;
  journal: string;
  pub_date: string;
  authors: string[];
  url: string;
}
