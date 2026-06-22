import type { FinanceOverviewRow } from '@/types/medical';
export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function buildMonthlyRevenue(rows: FinanceOverviewRow[], months = 6) {
  const now = new Date();
  const buckets: { label: string; key: string; value: number }[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    buckets.push({ label, key, value: 0 });
  }
  for (const row of rows) {
    const key = monthKey(row.date);
    const bucket = buckets.find((b) => b.key === key);
    if (bucket) bucket.value += row.amountPaid;
  }
  return buckets;
}

export function buildDailySparkline(rows: FinanceOverviewRow[], days = 10) {
  const now = new Date();
  const buckets: number[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const total = rows
      .filter((r) => r.date === key)
      .reduce((sum, r) => sum + r.amountPaid, 0);
    buckets.push(total);
  }
  return buckets;
}

export function sparklinePath(values: number[], width = 100, height = 32): string {
  if (values.length === 0) return '';
  const max = Math.max(...values, 1);
  const step = width / Math.max(values.length - 1, 1);
  return values
    .map((v, i) => {
      const x = i * step;
      const y = height - (v / max) * (height - 4) - 2;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export type CollectionBucket = 'paid' | 'partial' | 'pending';

export function collectionBucket(row: FinanceOverviewRow): CollectionBucket {
  const total = row.consultationFee + row.expensesTotal;
  if (row.balanceDue <= 0 || row.paymentStatus === 'paid') return 'paid';
  if (row.amountPaid > 0) return 'partial';
  return 'pending';
}

export function buildCollectionSummary(rows: FinanceOverviewRow[]) {
  let paidCount = 0;
  let partialCount = 0;
  let pendingCount = 0;
  let paidAmount = 0;
  let outstandingAmount = 0;
  let billedTotal = 0;

  for (const row of rows) {
    const total = row.consultationFee + row.expensesTotal;
    billedTotal += total;
    paidAmount += row.amountPaid;
    outstandingAmount += row.balanceDue;
    const bucket = collectionBucket(row);
    if (bucket === 'paid') paidCount += 1;
    else if (bucket === 'partial') partialCount += 1;
    else pendingCount += 1;
  }

  const collectionRate = billedTotal > 0 ? Math.round((paidAmount / billedTotal) * 100) : 100;
  const totalVisits = rows.length || 1;

  return {
    paidCount,
    partialCount,
    pendingCount,
    paidAmount,
    outstandingAmount,
    billedTotal,
    collectionRate,
    paidPct: Math.round((paidCount / totalVisits) * 100),
    partialPct: Math.round((partialCount / totalVisits) * 100),
    pendingPct: Math.round((pendingCount / totalVisits) * 100),
  };
}

export function buildWeeklyRevenue(rows: FinanceOverviewRow[]) {
  const ref = new Date();
  const start = new Date(ref);
  const day = ref.getDay();
  start.setDate(ref.getDate() - ((day + 6) % 7));
  start.setHours(0, 0, 0, 0);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const buckets = Array(7).fill(0);
  for (const row of rows) {
    const d = new Date(row.date);
    if (Number.isNaN(d.getTime()) || d < start) continue;
    const idx = (d.getDay() + 6) % 7;
    buckets[idx] += row.amountPaid;
  }
  const todayIndex = (ref.getDay() + 6) % 7;
  return { labels, buckets, todayIndex };
}

export function buildOutstandingRows(rows: FinanceOverviewRow[]) {
  return rows
    .filter((r) => r.balanceDue > 0)
    .sort((a, b) => b.balanceDue - a.balanceDue)
    .slice(0, 6);
}

export function patientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function statusLabel(row: FinanceOverviewRow): 'Paid' | 'Pending' | 'Partial' {
  const bucket = collectionBucket(row);
  if (bucket === 'paid') return 'Paid';
  if (bucket === 'partial') return 'Partial';
  return 'Pending';
}

export function rowsToCsv(rows: FinanceOverviewRow[], currency: string): string {
  const header = ['Patient', 'Date', 'Total', 'Paid', 'Due', 'Status', 'Currency'];
  const lines = rows.map((r) => [
    `"${r.patientName.replace(/"/g, '""')}"`,
    r.date,
    (r.consultationFee + r.expensesTotal).toFixed(2),
    r.amountPaid.toFixed(2),
    r.balanceDue.toFixed(2),
    statusLabel(r),
    currency,
  ]);
  return [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
}
