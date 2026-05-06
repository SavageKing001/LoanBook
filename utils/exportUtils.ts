import { Paths, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Platform } from 'react-native';

function fmtDate(s: string): string {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtAmount(n: number): string {
  return `₹${Number(n || 0).toLocaleString('en-IN')}`;
}

function escapeCSV(val: any): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportLoansCSV(loans: any[], payments: any[]): Promise<void> {
  const headers = [
    'Borrower', 'Principal', 'Interest Rate', 'Rate Type', 'Interest Type',
    'Start Date', 'Status', 'Monthly Interest', 'Total Collected', 'Phone', 'Notes',
  ];

  const rows = loans.map(loan => {
    const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
    const monthly = (loan.principal * rate) / 100;
    const loanPayments = payments.filter(p => p.loan_id === loan.id);
    const totalCollected = loanPayments.reduce((s: number, p: any) => s + Number(p.amount), 0);
    return [
      loan.borrower_name,
      loan.principal,
      `${loan.interest_rate}%`,
      loan.rate_frequency,
      loan.interest_type,
      fmtDate(loan.start_date),
      loan.status,
      monthly.toFixed(2),
      totalCollected.toFixed(2),
      loan.phone || '',
      loan.notes || '',
    ].map(escapeCSV).join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const fileName = `LoanBook_Export_${Date.now()}.csv`;
  const file = new File(Paths.document, fileName);
  file.write(csv);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export Loans CSV' });
  }
}

export async function exportLoanPDF(loan: any, payments: any[], schedule: any[]): Promise<void> {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  const monthly = (loan.principal * rate) / 100;
  const totalCollected = payments.reduce((s: number, p: any) => s + Number(p.amount), 0);

  const scheduleRows = schedule.map(s => `
    <tr>
      <td>${fmtDate(s.due_date)}</td>
      <td>${fmtAmount(s.expected_amount)}</td>
      <td>${fmtAmount(s.paid_amount || 0)}</td>
      <td style="color:${s.status === 'paid' ? '#22C55E' : s.status === 'overdue' ? '#EF4444' : '#D4A843'};font-weight:700">
        ${s.status}
      </td>
    </tr>`).join('');

  const paymentRows = payments.map(p => `
    <tr>
      <td>${fmtDate(p.payment_date)}</td>
      <td>${fmtAmount(p.amount)}</td>
      <td>${p.note || '—'}</td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 0; padding: 24px; }
  h1 { color: #D4A843; font-size: 22px; margin-bottom: 4px; }
  .sub { color: #555; font-size: 13px; margin-bottom: 20px; }
  .card { background: #f9f9f9; border-radius: 10px; padding: 16px; margin-bottom: 16px; }
  .row { display: flex; gap: 24px; flex-wrap: wrap; margin-bottom: 8px; }
  .stat-label { font-size: 11px; color: #888; text-transform: uppercase; }
  .stat-value { font-size: 16px; font-weight: 700; }
  .gold { color: #D4A843; }
  .green { color: #22C55E; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th { background: #111; color: #fff; padding: 10px 8px; text-align: left; font-size: 12px; }
  td { padding: 9px 8px; border-bottom: 1px solid #eee; }
  tr:last-child td { border-bottom: none; }
  h2 { font-size: 15px; color: #333; margin: 20px 0 8px; }
  .footer { color: #aaa; font-size: 11px; margin-top: 24px; text-align: center; }
</style>
</head>
<body>
<h1>LoanBook — Loan Report</h1>
<div class="sub">Generated on ${fmtDate(new Date().toISOString())}</div>

<div class="card">
  <div class="row">
    <div><div class="stat-label">Borrower</div><div class="stat-value">${loan.borrower_name}</div></div>
    ${loan.phone ? `<div><div class="stat-label">Phone</div><div class="stat-value">${loan.phone}</div></div>` : ''}
    <div><div class="stat-label">Status</div><div class="stat-value ${loan.status === 'active' ? 'green' : ''}">${loan.status}</div></div>
  </div>
  <div class="row">
    <div><div class="stat-label">Principal</div><div class="stat-value">${fmtAmount(loan.principal)}</div></div>
    <div><div class="stat-label">Interest Rate</div><div class="stat-value">${loan.interest_rate}% / ${loan.rate_frequency === 'monthly' ? 'mo' : 'yr'}</div></div>
    <div><div class="stat-label">Monthly Interest</div><div class="stat-value gold">${fmtAmount(monthly)}</div></div>
    <div><div class="stat-label">Start Date</div><div class="stat-value">${fmtDate(loan.start_date)}</div></div>
  </div>
  <div class="row">
    <div><div class="stat-label">Total Collected</div><div class="stat-value green">${fmtAmount(totalCollected)}</div></div>
    <div><div class="stat-label">Interest Type</div><div class="stat-value">${loan.interest_type}</div></div>
    ${loan.duration ? `<div><div class="stat-label">Duration</div><div class="stat-value">${loan.duration}</div></div>` : ''}
  </div>
  ${loan.notes ? `<div><div class="stat-label">Notes</div><div style="margin-top:4px;font-size:13px;">${loan.notes}</div></div>` : ''}
</div>

${schedule.length > 0 ? `
<h2>Payment Schedule</h2>
<table>
  <tr><th>Due Date</th><th>Expected</th><th>Paid</th><th>Status</th></tr>
  ${scheduleRows}
</table>` : ''}

${payments.length > 0 ? `
<h2>Payment History</h2>
<table>
  <tr><th>Date</th><th>Amount</th><th>Note</th></tr>
  ${paymentRows}
</table>` : ''}

<div class="footer">LoanBook · Loan Ledger Manager</div>
</body>
</html>`;

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const result = await Print.printToFileAsync({ html, base64: false });
  if (!result?.uri) {
    throw new Error('Could not generate PDF. Please try again.');
  }
  const { uri } = result;

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Export ${loan.borrower_name} Loan PDF`,
    });
  }
}
