import { Alert, Linking, Platform } from 'react-native';
import type { Patient } from '@/types/medical';
import {
  buildClinicLogoHtml,
  clinicBrandCss,
  CLINIC_ADDRESS,
  CLINIC_EMAIL,
  CLINIC_NAME,
  CLINIC_PHONE,
  CLINIC_TAGLINE,
  doctorAvatarUrl,
  formatDoctorName,
} from '@/utils/clinic-brand-html';

export type DoctorPrintProfile = {
  name: string;
  email?: string | null;
  phone?: string | null;
  specialty?: string | null;
};

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseMedicationLine(line: string): { drug: string; directions: string } {
  const dash = line.indexOf(' - ');
  if (dash >= 0) {
    return {
      drug: line.slice(0, dash).trim(),
      directions: line.slice(dash + 3).trim(),
    };
  }
  return { drug: line.trim(), directions: '' };
}

function formatRxDate(d = new Date()): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export type PrescriptionPrintInput = {
  patient: Patient;
  doctor: DoctorPrintProfile;
  bodyText: string;
  prescriptionId?: string;
};

export function buildPrescriptionHtml({
  patient,
  doctor,
  bodyText,
  prescriptionId,
}: PrescriptionPrintInput): string {
  const lines = bodyText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const doctorDisplay = formatDoctorName(doctor.name);
  const doctorPhone = (doctor.phone || '').trim() || CLINIC_PHONE;
  const doctorEmail = (doctor.email || '').trim() || CLINIC_EMAIL;
  const doctorSpecialty = (doctor.specialty || '').trim() || 'Consultant Physician';
  const avatarUrl = doctorAvatarUrl(doctor.name || 'Doctor');

  const rxRows =
    lines.length === 0
      ? '<tr><td colspan="3" class="muted">No medications prescribed</td></tr>'
      : lines
          .map((line, i) => {
            const { drug, directions } = parseMedicationLine(line);
            return `<tr>
              <td class="rx-num">${i + 1}</td>
              <td class="rx-drug">${esc(drug)}</td>
              <td class="rx-dir">${directions ? esc(directions) : '<span class="muted">As directed</span>'}</td>
            </tr>`;
          })
          .join('');

  const allergyBanner =
    patient.allergies.length > 0
      ? `<div class="allergy-banner">
          <strong>⚠ Known allergies:</strong> ${esc(patient.allergies.join(', '))}
        </div>`
      : '';

  const chronicNote =
    patient.chronicDiseases.length > 0
      ? `<div class="info-chip">Chronic: ${esc(patient.chronicDiseases.join(', '))}</div>`
      : '';

  const insuranceLine = patient.insurance
    ? `<div class="meta-row"><span class="meta-label">Insurance</span><span>${esc(patient.insurance)}</span></div>`
    : '';

  const rxId = prescriptionId ? esc(prescriptionId) : `RX-${Date.now().toString(36).toUpperCase()}`;
  const generated = formatRxDate();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Prescription — ${esc(patient.name)}</title>
  <style>
    * { box-sizing: border-box; }
    @page { margin: 14mm 12mm; }
    body {
      font-family: Georgia, 'Times New Roman', Times, serif;
      color: #0f172a;
      margin: 0;
      padding: 20px 24px;
      font-size: 13px;
      line-height: 1.5;
      background: #fff;
    }
    ${clinicBrandCss()}
    .sheet {
      max-width: 760px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding: 20px 22px 16px;
      border-bottom: 3px double #2563eb;
      background: linear-gradient(180deg, #f8fafc 0%, #fff 100%);
    }
    .header-left { flex: 1; min-width: 0; }
    .clinic-tagline {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 600;
      margin: 8px 0 10px;
    }
    .clinic-contact {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      color: #475569;
      line-height: 1.65;
    }
    .rx-badge {
      flex-shrink: 0;
      width: 68px;
      height: 68px;
      border: 3px solid #2563eb;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: system-ui, sans-serif;
      font-size: 34px;
      font-weight: 800;
      color: #2563eb;
      background: #eff6ff;
    }
    .title-bar {
      font-family: system-ui, sans-serif;
      background: #1e3a8a;
      color: #fff;
      text-align: center;
      padding: 8px 16px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.22em;
      text-transform: uppercase;
    }
    .doctor-card {
      display: flex;
      align-items: center;
      gap: 14px;
      margin: 16px 22px 0;
      padding: 14px 16px;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      background: #fafafa;
      font-family: system-ui, sans-serif;
    }
    .doctor-photo {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      border: 3px solid #2563eb;
      object-fit: cover;
      flex-shrink: 0;
    }
    .doctor-name {
      font-size: 16px;
      font-weight: 800;
      color: #0b1c30;
      margin: 0 0 2px;
    }
    .doctor-specialty {
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      margin: 0 0 6px;
    }
    .doctor-contact {
      font-size: 11px;
      color: #64748b;
      line-height: 1.5;
    }
    .body { padding: 16px 22px 22px; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 20px;
      margin-bottom: 16px;
      font-family: system-ui, sans-serif;
    }
    .meta-block {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
      background: #fff;
    }
    .meta-block-title {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #64748b;
      font-weight: 700;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      margin-bottom: 4px;
    }
    .meta-label { color: #64748b; font-weight: 600; flex-shrink: 0; }
    .patient-name {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 6px;
    }
    .info-chip {
      display: inline-block;
      margin-top: 8px;
      font-size: 10px;
      background: #eff6ff;
      color: #1d4ed8;
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 600;
    }
    .allergy-banner {
      font-family: system-ui, sans-serif;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 12px;
      margin: 0 22px 14px;
    }
    .med-section-title {
      font-family: system-ui, sans-serif;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #64748b;
      font-weight: 700;
      margin-bottom: 10px;
    }
    table.rx-table {
      width: 100%;
      border-collapse: collapse;
      font-family: system-ui, sans-serif;
      margin-bottom: 20px;
    }
    .rx-table th {
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      padding: 8px 10px;
      border-bottom: 2px solid #2563eb;
      font-weight: 700;
    }
    .rx-table td {
      padding: 11px 10px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      font-size: 13px;
    }
    .rx-num {
      width: 36px;
      font-weight: 700;
      color: #2563eb;
      text-align: center;
    }
    .rx-drug { font-weight: 700; color: #0f172a; width: 38%; }
    .rx-dir { color: #334155; }
    .muted { color: #94a3b8; font-style: italic; }
    .sig-block {
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid #e2e8f0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      font-family: system-ui, sans-serif;
    }
    .sig-line {
      border-bottom: 1px solid #0f172a;
      height: 36px;
      margin-bottom: 6px;
    }
    .sig-label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      font-weight: 600;
    }
    .sig-name { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 4px; }
    .footer {
      padding: 12px 22px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      font-family: system-ui, sans-serif;
      font-size: 9px;
      color: #94a3b8;
      text-align: center;
      line-height: 1.6;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: none; border-radius: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="header-left">
        ${buildClinicLogoHtml()}
        <p class="clinic-tagline">${esc(CLINIC_TAGLINE)}</p>
        <div class="clinic-contact">
          ${esc(CLINIC_ADDRESS)}<br />
          Clinic: ${esc(CLINIC_PHONE)} · ${esc(CLINIC_EMAIL)}
        </div>
      </div>
      <div class="rx-badge" aria-hidden="true">℞</div>
    </div>

    <div class="title-bar">Official Medical Prescription</div>

    <div class="doctor-card">
      <img class="doctor-photo" src="${esc(avatarUrl)}" alt="" />
      <div>
        <p class="doctor-name">${esc(doctorDisplay)}</p>
        <p class="doctor-specialty">${esc(doctorSpecialty)}</p>
        <div class="doctor-contact">
          Tel: ${esc(doctorPhone)}<br />
          Email: ${esc(doctorEmail)}
        </div>
      </div>
    </div>

    ${allergyBanner}

    <div class="body">
      <div class="meta-grid">
        <div class="meta-block">
          <div class="meta-block-title">Patient information</div>
          <div class="patient-name">${esc(patient.name)}</div>
          <div class="meta-row">
            <span class="meta-label">Age / Sex</span>
            <span>${patient.age} years · ${esc(patient.gender)}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Patient ID</span>
            <span>${esc(patient.id)}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Phone</span>
            <span>${esc(patient.phone)}</span>
          </div>
          ${insuranceLine}
          ${chronicNote}
        </div>

        <div class="meta-block">
          <div class="meta-block-title">Prescription details</div>
          <div class="meta-row">
            <span class="meta-label">Date issued</span>
            <span>${esc(generated)}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Rx reference</span>
            <span>${rxId}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">Issuing facility</span>
            <span>${esc(CLINIC_NAME)}</span>
          </div>
        </div>
      </div>

      <div class="med-section-title">Medications prescribed</div>
      <table class="rx-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Medication</th>
            <th>Directions / Dosage</th>
          </tr>
        </thead>
        <tbody>
          ${rxRows}
        </tbody>
      </table>

      <div class="sig-block">
        <div>
          <div class="sig-line"></div>
          <div class="sig-label">Authorized prescriber</div>
          <div class="sig-name">${esc(doctorDisplay)}</div>
          <div class="sig-label" style="margin-top:4px">${esc(doctorSpecialty)}</div>
        </div>
        <div>
          <div class="sig-line"></div>
          <div class="sig-label">Date &amp; stamp</div>
          <div class="sig-name">${esc(generated)}</div>
        </div>
      </div>
    </div>

    <div class="footer">
      This prescription was issued electronically by ${esc(doctorDisplay)} at ${esc(CLINIC_NAME)}.<br />
      Valid only with prescriber verification · ${esc(doctorPhone)} · Ref: ${rxId}
    </div>
  </div>
</body>
</html>`;
}

export async function printPrescription(input: PrescriptionPrintInput): Promise<void> {
  const html = buildPrescriptionHtml(input);

  try {
    const Print = await import('expo-print');
    const { uri } = await Print.printToFileAsync({ html });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
        return;
      }
    }

    const canOpen = await Linking.canOpenURL(uri);
    if (canOpen) {
      await Linking.openURL(uri);
    } else {
      await Print.printAsync({ html });
    }
  } catch {
    try {
      const Print = await import('expo-print');
      await Print.printAsync({ html });
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          win.focus();
          win.print();
          return;
        }
      }
      Alert.alert('Print blocked', 'Allow pop-ups to print the prescription.');
    }
  }
}
