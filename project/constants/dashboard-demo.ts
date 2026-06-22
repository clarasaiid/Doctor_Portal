import type { Appointment, FinanceOverview, PubMedArticle } from '@/types/medical';
import { localDateString } from '@/utils/date';
import { cp } from '@/constants/carepulse-theme';

/** Set to false when you want live API data on the dashboard again. */
export const DASHBOARD_DEMO_MODE = true;

export type DemoMessageItem = {
  id: string;
  label: string;
  body: string;
  at: string;
  unread: boolean;
  dotColor: string;
  href?: string;
};

function minsAgoIso(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

export const DEMO_MESSAGES: DemoMessageItem[] = [
  {
    id: 'demo-reception-nada',
    label: 'Nada · Reception',
    body: 'Dr., Nour Hassan is checked in and ready in Room 2.',
    at: minsAgoIso(3),
    unread: true,
    dotColor: cp.error,
  },
  {
    id: 'demo-patient-mohamed',
    label: 'Patient: Mohamed El-Sayed',
    body: 'Can I take my insulin dose after dinner tonight?',
    at: minsAgoIso(12),
    unread: false,
    dotColor: cp.primary,
    href: '/messages?tab=patients',
  },
  {
    id: 'demo-patient-yasmine',
    label: 'Patient: Yasmine Ibrahim',
    body: 'Please confirm my HbA1c follow-up for next Thursday.',
    at: minsAgoIso(28),
    unread: false,
    dotColor: '#996100',
    href: '/messages?tab=patients',
  },
  {
    id: 'demo-reception-labs',
    label: 'Nada · Reception',
    body: 'Lab results for Ahmed Kamal have been uploaded.',
    at: minsAgoIso(55),
    unread: false,
    dotColor: cp.outlineVariant,
  },
];

export const DEMO_RESEARCH: PubMedArticle[] = [
  {
    pmid: 'demo-1',
    title: 'Glycemic Control and Metformin Adherence Among Type 2 Diabetes Patients in Greater Cairo',
    journal: 'Egyptian Journal of Internal Medicine',
    pub_date: '15 Jun 2026',
    authors: ['Hassan A.', 'El-Masry K.'],
    url: 'https://pubmed.ncbi.nlm.nih.gov/',
  },
  {
    pmid: 'demo-2',
    title: 'HbA1c Screening Practices in Egyptian Primary Care: A Nationwide Survey',
    journal: 'Diabetes Research and Clinical Practice',
    pub_date: '08 Jun 2026',
    authors: ['Ibrahim Y.', 'Salah M.'],
    url: 'https://pubmed.ncbi.nlm.nih.gov/',
  },
  {
    pmid: 'demo-3',
    title: 'Dietary Patterns and Prediabetes Risk in Urban Alexandria Cohorts',
    journal: 'PubMed',
    pub_date: '02 Jun 2026',
    authors: ['Mostafa H.', 'Nour F.'],
    url: 'https://pubmed.ncbi.nlm.nih.gov/',
  },
];

export const DEMO_FINANCE: FinanceOverview = {
  currency: 'EGP',
  totalCollected: 48200,
  totalOutstanding: 3600,
  appointmentCount: 38,
  revenueToday: 4850,
  revenueWeek: 28600,
  revenueMonth: 112400,
  rows: [],
};

/** Weekly revenue buckets (Mon–Sun) for the bar chart. */
export const DEMO_WEEKLY_CHART = [3200, 4100, 3800, 5200, 4600, 4850, 2900];

export const DEMO_VISIT_STATS = {
  booked: 12,
  completed: 8,
  cancelled: 2,
  remaining: 4,
  progress: 67,
  inProgress: true,
};

export function buildDemoAppointments(today: string, doctorId: string): Appointment[] {
  const base = doctorId || 'demo-doctor';
  const appt = (
    id: string,
    patientId: string,
    patientName: string,
    time: string,
    type: Appointment['type'],
    checkInStatus: Appointment['checkInStatus'],
    status: Appointment['status'] = 'scheduled'
  ): Appointment => ({
    id,
    patientId,
    patientName,
    date: today,
    time,
    type,
    status,
    checkInStatus,
    doctorId: base,
    consultationFee: type === 'new' ? 600 : 450,
    amountPaid: checkInStatus === 'completed' ? 450 : 0,
    paymentStatus: checkInStatus === 'completed' ? 'paid' : 'unpaid',
    currency: 'EGP',
  });

  const todayQueue: Appointment[] = [
    appt('demo-appt-1', 'demo-p-hana', 'Hana Mostafa', '08:30', 'follow-up', 'completed'),
    appt('demo-appt-2', 'demo-p-omar', 'Omar Farouk', '09:00', 'follow-up', 'completed'),
    appt('demo-appt-3', 'demo-p-layla', 'Layla Saeed', '09:15', 'new', 'completed'),
    appt('demo-appt-4', 'demo-p-ahmed', 'Ahmed Kamal', '09:30', 'follow-up', 'completed'),
    appt('demo-appt-5', 'demo-p-samira', 'Samira Fathy', '09:45', 'follow-up', 'completed'),
    appt('demo-appt-6', 'demo-p-dina', 'Dina Ashraf', '10:00', 'follow-up', 'completed'),
    appt('demo-appt-7', 'demo-p-tarek', 'Tarek Nabil', '10:05', 'follow-up', 'completed'),
    appt('demo-appt-8', 'demo-p-youssef', 'Youssef Ali', '10:10', 'new', 'completed'),
    appt('demo-appt-9', 'demo-p-nour', 'Nour Hassan', '10:15', 'follow-up', 'checked-in'),
    appt('demo-appt-10', 'demo-p-mohamed', 'Mohamed El-Sayed', '10:45', 'new', 'waiting'),
    appt('demo-appt-11', 'demo-p-yasmine', 'Yasmine Ibrahim', '11:30', 'follow-up', 'waiting'),
    appt('demo-appt-12', 'demo-p-fatima', 'Fatima Mahmoud', '14:00', 'new', 'waiting'),
    appt('demo-appt-cancel-1', 'demo-p-karim', 'Karim Abdel-Rahman', '15:00', 'follow-up', 'cancelled', 'cancelled'),
    appt('demo-appt-cancel-2', 'demo-p-mariam', 'Mariam Salah', '16:30', 'follow-up', 'cancelled', 'cancelled'),
  ];

  const calendarExtras: Appointment[] = [];
  const offsets = [-2, -1, 1, 3, 5, 8, 12];
  const names = ['Hana Mostafa', 'Omar Farouk', 'Layla Saeed', 'Tarek Nabil', 'Dina Ashraf', 'Samira Fathy', 'Youssef Ali'];
  offsets.forEach((offset, i) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    calendarExtras.push({
      id: `demo-cal-${i}`,
      patientId: `demo-cal-p-${i}`,
      patientName: names[i],
      date: localDateString(d),
      time: '11:00',
      type: 'follow-up',
      status: 'scheduled',
      checkInStatus: 'waiting',
      doctorId: base,
      currency: 'EGP',
    });
  });

  return [...todayQueue, ...calendarExtras];
}
