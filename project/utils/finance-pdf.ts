import { Platform, Alert, Linking } from 'react-native';
import type { FinanceOverview } from '@/types/medical';
import { buildMonthlyRevenue, statusLabel } from '@/utils/finance-charts';

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildFinanceReportHtml(data: FinanceOverview, doctorName: string): string {
  const currency = esc(data.currency);
  const months = buildMonthlyRevenue(data.rows);
  const generated = new Date().toLocaleString('en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const monthRows = months
    .map(
      (m) =>
        `<tr><td>${esc(m.label)}</td><td class="num">${m.value.toFixed(0)} ${currency}</td></tr>`
    )
    .join('');

  const txRows =
    data.rows.length === 0
      ? '<tr><td colspan="6" class="muted">No transactions recorded</td></tr>'
      : data.rows
          .map((r) => {
            const total = r.consultationFee + r.expensesTotal;
            const status = statusLabel(r);
            return `<tr>
              <td>${esc(r.patientName)}</td>
              <td>${esc(r.date)}</td>
              <td class="num">${total.toFixed(0)}</td>
              <td class="num">${r.amountPaid.toFixed(0)}</td>
              <td class="num">${r.balanceDue.toFixed(0)}</td>
              <td><span class="chip ${status.toLowerCase()}">${status}</span></td>
            </tr>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Finance Report</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      color: #0b1c30;
      padding: 32px;
      max-width: 900px;
      margin: 0 auto;
      font-size: 13px;
      line-height: 1.45;
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 28px;
    }
    .metric {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px;
      background: #f8f9ff;
    }
    .metric-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .metric-value { font-size: 22px; font-weight: 700; color: #0b1c30; }
    h2 { font-size: 15px; margin: 0 0 10px; color: #0b1c30; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      font-size: 12px;
    }
    th {
      text-align: left;
      background: #eff4ff;
      color: #434655;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 8px 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    td {
      padding: 8px 10px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .muted { color: #94a3b8; text-align: center; padding: 20px; }
    .chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .chip.paid { background: rgba(0,106,97,0.12); color: #006f66; }
    .chip.pending { background: rgba(120,75,0,0.12); color: #784b00; }
    .chip.partial { background: rgba(0,74,198,0.1); color: #004ac6; }
    .footer {
      margin-top: 32px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      font-size: 10px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <p class="meta">
    ${doctorName ? `Prepared for ${esc(doctorName)} · ` : ''}Generated ${esc(generated)}
  </p>

  <div class="metrics">
    <div class="metric">
      <div class="metric-label">Today's Revenue</div>
      <div class="metric-value">${(data.revenueToday ?? 0).toFixed(0)} ${currency}</div>
    </div>
    <div class="metric">
      <div class="metric-label">This Week</div>
      <div class="metric-value">${(data.revenueWeek ?? 0).toFixed(0)} ${currency}</div>
    </div>
    <div class="metric">
      <div class="metric-label">This Month</div>
      <div class="metric-value">${(data.revenueMonth ?? 0).toFixed(0)} ${currency}</div>
    </div>
  </div>

  <h2>Revenue by Month (last 6 months)</h2>
  <table>
    <thead><tr><th>Month</th><th class="num">Collected</th></tr></thead>
    <tbody>${monthRows}</tbody>
  </table>

  <h2>All Transactions (${data.rows.length})</h2>
  <table>
    <thead>
      <tr>
        <th>Patient</th>
        <th>Date</th>
        <th class="num">Total</th>
        <th class="num">Paid</th>
        <th class="num">Due</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>${txRows}</tbody>
  </table>

  <p class="footer">
    Total collected: ${data.totalCollected.toFixed(0)} ${currency} ·
    ${data.appointmentCount} appointment${data.appointmentCount === 1 ? '' : 's'}
  </p>
</body>
</html>`;
}

export async function exportFinancePdf(data: FinanceOverview, doctorName: string): Promise<void> {
  const html = buildFinanceReportHtml(data, doctorName);
  const filename = `financial-overview-${new Date().toISOString().slice(0, 10)}.pdf`;

  try {
    const Print = await import('expo-print');
    const { uri } = await Print.printToFileAsync({ html });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const link = document.createElement('a');
      link.href = uri;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    const canOpen = await Linking.canOpenURL(uri);
    if (canOpen) {
      await Linking.openURL(uri);
    } else {
      await Print.printAsync({ html });
    }
  } catch (e) {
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
      Alert.alert(
        'Export failed',
        e instanceof Error ? e.message : 'Could not generate PDF. Try again or use Print.'
      );
    }
  }
}
