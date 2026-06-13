import { Patient, Visit, LabReport, LabValuePoint, Appointment, Alert } from '@/types/medical';

export const patients: Patient[] = [
  {
    id: 'p1',
    name: 'Fatma Hassan',
    age: 45,
    gender: 'Female',
    phone: '+20 100 555 0101',
    email: 'fatma.hassan@email.com',
    insurance: 'Blue Cross Shield',
    status: 'critical',
    assignedDoctorId: 'd1',
    lastVisit: '2026-01-20',
    chronicDiseases: ['Hypertension', 'Type 2 Diabetes'],
    allergies: ['Penicillin', 'Latex'],
    currentMedications: ['Metformin 500mg', 'Lisinopril 10mg', 'Aspirin 81mg'],
    pastMedicalHistory: ['Appendectomy (2015)', 'Cesarean Section (2010)']
  },
  {
    id: 'p2',
    name: 'Ahmed Khalil',
    age: 62,
    gender: 'Male',
    phone: '+20 100 555 0102',
    email: 'ahmed.khalil@email.com',
    insurance: 'Medicare',
    status: 'follow-up',
    assignedDoctorId: 'd1',
    lastVisit: '2026-01-15',
    chronicDiseases: ['Coronary Artery Disease', 'Hyperlipidemia'],
    allergies: ['Sulfa drugs'],
    currentMedications: ['Atorvastatin 40mg', 'Clopidogrel 75mg', 'Metoprolol 50mg'],
    pastMedicalHistory: ['Coronary Angioplasty (2023)', 'Hypertension diagnosed 2018']
  },
  {
    id: 'p3',
    name: 'Amal Ibrahim',
    age: 28,
    gender: 'Female',
    phone: '+20 100 555 0103',
    email: 'amal.ibrahim@email.com',
    insurance: 'Aetna',
    status: 'stable',
    assignedDoctorId: 'd2',
    lastVisit: '2026-01-10',
    chronicDiseases: ['Asthma'],
    allergies: ['None known'],
    currentMedications: ['Albuterol Inhaler PRN', 'Fluticasone 250mcg'],
    pastMedicalHistory: ['Childhood asthma', 'Seasonal allergies']
  },
  {
    id: 'p4',
    name: 'Omar Mohamed',
    age: 55,
    gender: 'Male',
    phone: '+20 100 555 0104',
    email: 'omar.mohamed@email.com',
    insurance: 'United Healthcare',
    status: 'follow-up',
    assignedDoctorId: 'd1',
    lastVisit: '2026-01-18',
    chronicDiseases: ['Chronic Kidney Disease Stage 3', 'Hypertension'],
    allergies: ['Iodine contrast'],
    currentMedications: ['Losartan 100mg', 'Furosemide 40mg', 'Calcium carbonate'],
    pastMedicalHistory: ['Kidney stones (2020)', 'HTN diagnosed 2015']
  },
  {
    id: 'p5',
    name: 'Nour El-Sayed',
    age: 39,
    gender: 'Female',
    phone: '+20 100 555 0105',
    email: 'nour.elsayed@email.com',
    insurance: 'Cigna',
    status: 'stable',
    assignedDoctorId: 'd2',
    lastVisit: '2026-01-22',
    chronicDiseases: [],
    allergies: ['Shellfish'],
    currentMedications: ['Multivitamin'],
    pastMedicalHistory: ['Annual wellness visit']
  },
  {
    id: 'p6',
    name: 'Youssef Abdel-Rahman',
    age: 71,
    gender: 'Male',
    phone: '+20 100 555 0106',
    email: 'youssef.abdelrahman@email.com',
    insurance: 'Medicare',
    status: 'critical',
    assignedDoctorId: 'd1',
    lastVisit: '2026-01-23',
    chronicDiseases: ['COPD', 'Heart Failure', 'Atrial Fibrillation'],
    allergies: ['Aspirin'],
    currentMedications: ['Warfarin 5mg', 'Spiriva', 'Carvedilol 25mg', 'Furosemide 80mg'],
    pastMedicalHistory: ['MI (2021)', 'CABG (2021)', 'Smoking 40 pack-years (quit 2020)']
  }
];

export const visits: Visit[] = [
  {
    id: 'v1',
    patientId: 'p1',
    date: '2026-01-20',
    type: 'follow-up',
    chiefComplaint: 'Follow-up for diabetes management',
    diagnosis: 'Type 2 Diabetes Mellitus, uncontrolled',
    icdCode: 'E11.65',
    notes: 'HbA1c elevated at 8.2%. Discussed medication adjustment. Patient reports compliance issues. Referred to nutritionist.',
    doctorId: 'd1',
    vitalSigns: {
      bloodPressure: '145/92',
      heartRate: 82,
      temperature: 98.4,
      respiratoryRate: 16,
      oxygenSaturation: 98,
      weight: 178,
      height: 165,
      recordedAt: '2026-01-20T10:30:00Z'
    }
  },
  {
    id: 'v2',
    patientId: 'p2',
    date: '2026-01-15',
    type: 'follow-up',
    chiefComplaint: 'Chest pain evaluation',
    diagnosis: 'Stable angina',
    icdCode: 'I20.9',
    notes: 'Patient reports occasional chest discomfort with exertion. EKG shows no acute changes. Stress test scheduled.',
    doctorId: 'd1',
    vitalSigns: {
      bloodPressure: '128/78',
      heartRate: 68,
      temperature: 98.2,
      respiratoryRate: 14,
      oxygenSaturation: 99,
      weight: 185,
      height: 175,
      recordedAt: '2026-01-15T14:00:00Z'
    }
  },
  {
    id: 'v3',
    patientId: 'p6',
    date: '2026-01-23',
    type: 'follow-up',
    chiefComplaint: 'Shortness of breath, worsening',
    diagnosis: 'Acute on chronic systolic heart failure',
    icdCode: 'I50.23',
    notes: 'Patient presents with increased dyspnea and lower extremity edema. Lungs with bilateral crackles. Increased furosemide dose. Consider hospitalization if no improvement in 48 hours.',
    doctorId: 'd1',
    vitalSigns: {
      bloodPressure: '110/70',
      heartRate: 94,
      temperature: 98.1,
      respiratoryRate: 22,
      oxygenSaturation: 91,
      weight: 195,
      height: 172,
      recordedAt: '2026-01-23T09:15:00Z'
    }
  }
];

export const labReports: LabReport[] = [
  {
    id: 'l1',
    patientId: 'p1',
    type: 'lab',
    title: 'HbA1c Test',
    date: '2026-01-19',
    status: 'abnormal',
    results: 'HbA1c: 8.2% (Goal: <7.0%)\nFasting Glucose: 165 mg/dL\nLipid Panel: Within normal limits'
  },
  {
    id: 'l2',
    patientId: 'p2',
    type: 'imaging',
    title: 'Chest X-Ray',
    date: '2026-01-15',
    status: 'normal',
    results: 'No acute cardiopulmonary findings. Heart size normal. No infiltrates.'
  },
  {
    id: 'l3',
    patientId: 'p6',
    type: 'lab',
    title: 'BNP and Basic Metabolic Panel',
    date: '2026-01-23',
    status: 'critical',
    results: 'BNP: 1250 pg/mL (Elevated - indicates heart failure)\nCreatinine: 1.8 mg/dL\nPotassium: 5.2 mEq/L\nSodium: 133 mEq/L'
  },
  {
    id: 'l4',
    patientId: 'p4',
    type: 'lab',
    title: 'Renal Function Panel',
    date: '2026-01-17',
    status: 'abnormal',
    results: 'eGFR: 42 mL/min/1.73m² (Stage 3b CKD)\nCreatinine: 1.9 mg/dL\nBUN: 32 mg/dL'
  }
];

/** Historic numeric lab values for trend graphs (هل القيمة بتقل ولا بتزيد) */
export const labValueHistory: LabValuePoint[] = [
  { patientId: 'p1', metric: 'HbA1c', value: 9.0, unit: '%', date: '2025-10-15' },
  { patientId: 'p1', metric: 'HbA1c', value: 8.5, unit: '%', date: '2025-12-10' },
  { patientId: 'p1', metric: 'HbA1c', value: 8.2, unit: '%', date: '2026-01-19' },
  { patientId: 'p1', metric: 'Fasting Glucose', value: 180, unit: 'mg/dL', date: '2025-10-15' },
  { patientId: 'p1', metric: 'Fasting Glucose', value: 172, unit: 'mg/dL', date: '2025-12-10' },
  { patientId: 'p1', metric: 'Fasting Glucose', value: 165, unit: 'mg/dL', date: '2026-01-19' },
  { patientId: 'p1', metric: 'Weight', value: 85, unit: 'kg', date: '2025-10-15' },
  { patientId: 'p1', metric: 'Weight', value: 83, unit: 'kg', date: '2025-12-10' },
  { patientId: 'p1', metric: 'Weight', value: 81, unit: 'kg', date: '2026-01-19' },
  { patientId: 'p4', metric: 'eGFR', value: 48, unit: 'mL/min/1.73m²', date: '2025-11-01' },
  { patientId: 'p4', metric: 'eGFR', value: 45, unit: 'mL/min/1.73m²', date: '2025-12-15' },
  { patientId: 'p4', metric: 'eGFR', value: 42, unit: 'mL/min/1.73m²', date: '2026-01-17' },
  { patientId: 'p4', metric: 'Creatinine', value: 1.6, unit: 'mg/dL', date: '2025-11-01' },
  { patientId: 'p4', metric: 'Creatinine', value: 1.8, unit: 'mg/dL', date: '2025-12-15' },
  { patientId: 'p4', metric: 'Creatinine', value: 1.9, unit: 'mg/dL', date: '2026-01-17' },
  { patientId: 'p6', metric: 'BNP', value: 800, unit: 'pg/mL', date: '2025-12-01' },
  { patientId: 'p6', metric: 'BNP', value: 950, unit: 'pg/mL', date: '2026-01-10' },
  { patientId: 'p6', metric: 'BNP', value: 1250, unit: 'pg/mL', date: '2026-01-23' },
  { patientId: 'p6', metric: 'Systolic BP', value: 145, unit: 'mmHg', date: '2025-12-01' },
  { patientId: 'p6', metric: 'Systolic BP', value: 140, unit: 'mmHg', date: '2026-01-10' },
  { patientId: 'p6', metric: 'Systolic BP', value: 138, unit: 'mmHg', date: '2026-01-23' },
];

/** Maps lab report title to metric keys we have in labValueHistory */
export const reportTitleToMetrics: Record<string, string[]> = {
  'HbA1c Test': ['HbA1c', 'Fasting Glucose', 'Weight'],
  'Renal Function Panel': ['eGFR', 'Creatinine', 'BUN'],
  'BNP and Basic Metabolic Panel': ['BNP', 'Creatinine', 'Potassium', 'Sodium', 'Systolic BP'],
};

export const appointments: Appointment[] = [
  {
    id: 'a1',
    patientId: 'p1',
    patientName: 'Fatma Hassan',
    date: '2026-01-23',
    time: '09:00',
    type: 'follow-up',
    status: 'scheduled',
    checkInStatus: 'waiting',
    doctorId: 'd1'
  },
  {
    id: 'a2',
    patientId: 'p3',
    patientName: 'Amal Ibrahim',
    date: '2026-01-23',
    time: '10:30',
    type: 'follow-up',
    status: 'scheduled',
    checkInStatus: 'in-progress',
    doctorId: 'd2'
  },
  {
    id: 'a3',
    patientId: 'p4',
    patientName: 'Omar Mohamed',
    date: '2026-01-23',
    time: '14:00',
    type: 'follow-up',
    status: 'scheduled',
    checkInStatus: 'waiting',
    doctorId: 'd1'
  },
  {
    id: 'a4',
    patientId: 'p2',
    patientName: 'Ahmed Khalil',
    date: '2026-01-24',
    time: '09:30',
    type: 'follow-up',
    status: 'scheduled',
    checkInStatus: 'waiting',
    doctorId: 'd1'
  },
  {
    id: 'a5',
    patientId: 'p5',
    patientName: 'Nour El-Sayed',
    date: '2026-01-24',
    time: '11:00',
    type: 'new',
    status: 'scheduled',
    checkInStatus: 'waiting',
    doctorId: 'd2'
  },
  {
    id: 'a6',
    patientId: 'p5',
    patientName: 'Nour El-Sayed',
    date: '2026-01-23',
    time: '11:30',
    type: 'follow-up',
    status: 'completed',
    checkInStatus: 'completed',
    doctorId: 'd1'
  },
  {
    id: 'a7',
    patientId: 'p1',
    patientName: 'Fatma Hassan',
    date: '2026-01-26',
    time: '08:00',
    type: 'surgery',
    status: 'scheduled',
    doctorId: 'd1'
  },
  {
    id: 'a8',
    patientId: 'p2',
    patientName: 'Ahmed Khalil',
    date: '2026-01-28',
    time: '11:00',
    type: 'surgery',
    status: 'scheduled',
    doctorId: 'd1'
  }
];

export const alerts: Alert[] = [
  {
    id: 'al1',
    type: 'lab',
    severity: 'critical',
    patientId: 'p6',
    patientName: 'Youssef Abdel-Rahman',
    message: 'Critical BNP level detected: 1250 pg/mL. Immediate evaluation recommended.',
    date: '2026-01-23T09:30:00Z',
    read: false
  },
  {
    id: 'al2',
    type: 'lab',
    severity: 'high',
    patientId: 'p1',
    patientName: 'Fatma Hassan',
    message: 'HbA1c elevated at 8.2%. Patient requires medication adjustment.',
    date: '2026-01-19T14:20:00Z',
    read: false
  },
  {
    id: 'al3',
    type: 'follow-up',
    severity: 'medium',
    patientId: 'p2',
    patientName: 'Ahmed Khalil',
    message: 'Stress test needed - scheduled for next week. Ensure patient is prepared.',
    date: '2026-01-15T16:00:00Z',
    read: true
  },
  {
    id: 'al4',
    type: 'risk',
    severity: 'high',
    patientId: 'p4',
    patientName: 'Omar Mohamed',
    message: 'Kidney function declining - eGFR 42. Consider nephrology referral.',
    date: '2026-01-17T11:00:00Z',
    read: false
  }
];

export const doctors = [
  { id: 'd1', name: 'Dr. Ahmed Hassan' },
  { id: 'd2', name: 'Dr. Nour Ibrahim' },
  { id: 'd3', name: 'Dr. Karim Mohamed' }
];
