/** Turn enum-style appointment types into readable labels. */
export function humanizeAppointmentType(raw: string): string {
  const normalized = raw
    .replace(/^AppointmentType\./i, '')
    .replace(/_/g, '-')
    .toLowerCase()
    .trim();
  const labels: Record<string, string> = {
    'follow-up': 'follow up',
    followup: 'follow up',
    new: 'new patient',
    surgery: 'surgery',
  };
  return labels[normalized] ?? normalized.replace(/-/g, ' ');
}

export function formatVisitNotes(notes?: string | null): string {
  if (!notes?.trim()) return 'No additional notes.';
  return notes
    .replace(/AppointmentType\.(\w+)/gi, (_, type) => humanizeAppointmentType(type))
    .replace(/\b(follow-up|follow_up)\b/gi, 'follow up')
    .replace(/\bnew\b/gi, (m, offset, str) => {
      const before = str.slice(Math.max(0, offset - 6), offset).toLowerCase();
      return before.includes('type:') ? 'new patient' : m;
    });
}

export function formatGender(gender?: string | null): string {
  if (!gender?.trim()) return '';
  const g = gender.trim().toLowerCase();
  if (g === 'f' || g === 'female') return 'Female';
  if (g === 'm' || g === 'male') return 'Male';
  return gender.charAt(0).toUpperCase() + gender.slice(1).toLowerCase();
}
