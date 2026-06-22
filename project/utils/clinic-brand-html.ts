/** Inline HTML/SVG for Diabetes Care Hub letterhead (print-safe, no external assets). */

export const CLINIC_NAME = 'Diabetes Care Hub';
export const CLINIC_TAGLINE = 'Endocrinology & Diabetes Care';
export const CLINIC_ADDRESS = '123 Medical Center Drive, Cairo, Egypt';
export const CLINIC_PHONE = '+20 100 000 0000';
export const CLINIC_EMAIL = 'care@diabetescarehub.com';

export function buildClinicLogoHtml(): string {
  return `<div class="brand-logo" aria-label="${CLINIC_NAME}">
  <div class="brand-diabetes">DIABETES</div>
  <div class="brand-care-row">
    <span class="brand-line brand-line-blue"></span>
    <span class="brand-care">CARE HUB</span>
    <span class="brand-line brand-line-light"></span>
  </div>
</div>`;
}

export function clinicBrandCss(): string {
  return `
    .brand-logo { display: inline-block; }
    .brand-diabetes {
      font-family: system-ui, -apple-system, Segoe UI, sans-serif;
      font-size: 20px;
      font-weight: 800;
      color: #2563eb;
      letter-spacing: 0.12em;
      line-height: 1.1;
    }
    .brand-care-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 4px;
    }
    .brand-line {
      height: 2px;
      width: 18px;
      border-radius: 1px;
      display: inline-block;
    }
    .brand-line-blue { background: #3b82f6; }
    .brand-line-light { background: #60a5fa; }
    .brand-care {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      font-weight: 700;
      color: #004ac6;
      letter-spacing: 0.16em;
    }
  `;
}

export function doctorAvatarUrl(name: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563eb&color=fff&size=128&bold=true`;
}

export function formatDoctorName(name: string): string {
  const n = (name || 'Physician').trim();
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`;
}
