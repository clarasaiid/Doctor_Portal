import type { ConsultationReportRecord, MedicalReportExtraction } from '@/types/medical';

/** Fill empty clinical sections on the patient page for screenshots. */
export const PATIENT_DETAIL_DEMO_MODE = true;

export const DEMO_PATIENT_DISPLAY_NAME = 'Mariam Mohamed';

const daysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

export const DEMO_CONSULTATION_REPORTS: ConsultationReportRecord[] = [
  {
    id: 'demo-consult-1',
    patientId: 'demo',
    doctorName: 'Dr. Amira El-Sayed',
    createdAt: daysAgo(14),
    transcript: 'Patient reports improved energy levels. Discussed fasting glucose readings.',
    report: {
      chief_complaint: 'HbA1c follow-up — review glycemic control',
      symptoms: ['Mild fatigue', 'Increased thirst (resolved)'],
      duration: '3 months since last visit',
      medical_history: ['Type 2 diabetes', 'Hypertension'],
      medications: ['Metformin 500mg BID', 'Paracetamol 10mg PRN'],
      doctor_notes: 'Encouraged continued metformin. Dietary diary reviewed.',
      impression: 'Improving glycemic trend. Continue current plan; repeat HbA1c in 3 months.',
    },
  },
  {
    id: 'demo-consult-2',
    patientId: 'demo',
    doctorName: 'Dr. Amira El-Sayed',
    createdAt: daysAgo(45),
    transcript: 'Medication adherence and lifestyle counseling.',
    report: {
      chief_complaint: 'Routine diabetes medication review',
      symptoms: ['No hypoglycemic episodes'],
      duration: 'Ongoing',
      medical_history: ['Type 2 diabetes'],
      medications: ['Metformin 500mg BID'],
      doctor_notes: 'Patient compliant with medications. Walking 30 min daily.',
      impression: 'Stable on current regimen.',
    },
  },
];

export const DEMO_MEDICAL_REPORTS: MedicalReportExtraction[] = [
  {
    id: 'demo-lab-hba1c',
    patientId: 'demo',
    facilityName: 'Cairo Diabetes Lab',
    reportDate: daysAgo(10),
    createdAt: daysAgo(10),
    sourceFilename: 'hba1c_panel.pdf',
    test_lines: [
      {
        id: 'demo-t1',
        extractionId: 'demo-lab-hba1c',
        lineIndex: 0,
        testName: 'HbA1c',
        valueText: '6.8',
        valueNumeric: 6.8,
        unit: '%',
        refLow: 4,
        refHigh: 5.6,
        statusFlag: 'H',
      },
      {
        id: 'demo-t2',
        extractionId: 'demo-lab-hba1c',
        lineIndex: 1,
        testName: 'Fasting Glucose',
        valueText: '112',
        valueNumeric: 112,
        unit: 'mg/dL',
        refLow: 70,
        refHigh: 99,
        statusFlag: 'H',
      },
    ],
    prediabetes_risk: { risk_category: 'moderate', risk_probability: '0.62' },
    pipeline: ['ocr', 'prediabetes_risk_model'],
  },
  {
    id: 'demo-lab-lipid',
    patientId: 'demo',
    facilityName: 'Nile Diagnostics',
    reportDate: daysAgo(38),
    createdAt: daysAgo(38),
    sourceFilename: 'lipid_profile.pdf',
    test_lines: [
      {
        id: 'demo-t3',
        extractionId: 'demo-lab-lipid',
        lineIndex: 0,
        testName: 'Total Cholesterol',
        valueText: '198',
        valueNumeric: 198,
        unit: 'mg/dL',
        refLow: 0,
        refHigh: 200,
        statusFlag: '',
      },
      {
        id: 'demo-t4',
        extractionId: 'demo-lab-lipid',
        lineIndex: 1,
        testName: 'LDL',
        valueText: '118',
        valueNumeric: 118,
        unit: 'mg/dL',
        refLow: 0,
        refHigh: 100,
        statusFlag: 'H',
      },
      {
        id: 'demo-t5',
        extractionId: 'demo-lab-lipid',
        lineIndex: 2,
        testName: 'HDL',
        valueText: '52',
        valueNumeric: 52,
        unit: 'mg/dL',
        refLow: 40,
        refHigh: 60,
        statusFlag: '',
      },
    ],
    pipeline: ['ocr'],
  },
];

export const DEMO_VITALS = {
  bloodPressure: '118/76',
  heartRate: 72,
};
