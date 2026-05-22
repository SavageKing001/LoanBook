/**
 * reportsUtils.ts
 * Pure calculation helpers for the enhanced Reports screen.
 * All functions are side-effect free; they operate on already-fetched data.
 */

// ── Types ──────────────────────────────────────────────────────────────────

export interface PnLResult {
  totalLent: number;           // sum of all loan principals
  interestExpected: number;    // sum of (expected_amount - principal_component) across schedule
  totalCollected: number;      // sum of all payment amounts
  totalOutstanding: number;    // principal lent - principal already repaid
  netProfit: number;           // interest portion of collected payments
}

export interface CollectionEfficiencyResult {
  expectedTotal: number;
  actualTotal: number;
  efficiencyPct: number;       // (actual / expected) × 100, capped at 100
  onTimeCount: number;
  lateCount: number;
  missedCount: number;
}

export interface MonthlyEfficiencyRow {
  monthKey: string;            // 'Jan 2026'
  monthLabel: string;          // 'Jan'
  year: number;
  expected: number;
  collected: number;
  efficiencyPct: number;
}

export interface BorrowerReportRow {
  borrowerName: string;
  totalBorrowed: number;
  totalPaid: number;
  outstanding: number;
  lastPaymentDate: string | null;
  loanCount: number;
}

// ── P&L ───────────────────────────────────────────────────────────────────

/**
 * Calculate Profit & Loss across all loans.
 *
 * @param loans    - All loan records for the user
 * @param payments - All payment records for the user
 * @param schedules - All payment_schedule records (used to split interest vs principal)
 */
export function calculatePnL(
  loans: any[],
  payments: any[],
  schedules: any[],
): PnLResult {
  const totalLent = loans.reduce((s, l) => s + Number(l.principal || 0), 0);
  const totalCollected = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

  // Interest expected = sum of (expected_amount - principal_component) for all schedule rows
  const interestExpected = schedules.reduce((s, row) => {
    const total = Number(row.expected_amount || 0);
    const princ = Number(row.principal_component || 0);
    return s + Math.max(0, total - princ);
  }, 0);

  // Principal repaid = sum of principal_component for PAID schedule rows
  const principalRepaid = schedules
    .filter(r => r.status === 'paid' || r.status === 'partial')
    .reduce((s, r) => s + Number(r.principal_component || 0), 0);

  const totalOutstanding = Math.max(0, totalLent - principalRepaid);

  // Net profit = interest component of collected payments
  // Approximation: totalCollected - principalRepaid (can't be negative)
  const netProfit = Math.max(0, totalCollected - principalRepaid);

  return { totalLent, interestExpected, totalCollected, totalOutstanding, netProfit };
}

// ── Collection Efficiency ─────────────────────────────────────────────────

/**
 * Per-month collection efficiency.
 * Builds rows for the last N months.
 *
 * @param loans     - All loan records
 * @param payments  - All payment records (must have payment_date)
 * @param schedules - All payment_schedule rows (must have due_date, status, expected_amount)
 * @param months    - How many months back to include (default 12)
 */
export function getMonthlyEfficiency(
  loans: any[],
  payments: any[],
  schedules: any[],
  months = 12,
): MonthlyEfficiencyRow[] {
  const rows: MonthlyEfficiencyRow[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const year = d.getFullYear();
    const monthIdx = d.getMonth(); // 0-based

    const monthLabel = d.toLocaleDateString('en-GB', { month: 'short' });
    const monthKey   = d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

    // Expected = sum of schedule rows due in this month
    const expected = schedules
      .filter(s => {
        const dd = new Date(s.due_date);
        return dd.getFullYear() === year && dd.getMonth() === monthIdx;
      })
      .reduce((sum, s) => sum + Number(s.expected_amount || 0), 0);

    // Collected = sum of payments made in this month
    const collected = payments
      .filter(p => {
        if (!p.payment_date) return false;
        const pd = new Date(p.payment_date);
        return pd.getFullYear() === year && pd.getMonth() === monthIdx;
      })
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const efficiencyPct = expected > 0
      ? Math.min(100, (collected / expected) * 100)
      : collected > 0 ? 100 : 0;

    rows.push({ monthKey, monthLabel, year, expected, collected, efficiencyPct });
  }

  return rows;
}

/**
 * Collection efficiency for a specific month (used for the "overview" number).
 * Returns on_time / late / missed counts from schedule statuses.
 */
export function calculateCollectionEfficiency(
  loans: any[],
  payments: any[],
  schedules: any[],
  month: Date,
): CollectionEfficiencyResult {
  const year = month.getFullYear();
  const monthIdx = month.getMonth();

  const monthSchedules = schedules.filter(s => {
    const dd = new Date(s.due_date);
    return dd.getFullYear() === year && dd.getMonth() === monthIdx;
  });

  const expectedTotal = monthSchedules.reduce((s, r) => s + Number(r.expected_amount || 0), 0);

  const monthPayments = payments.filter(p => {
    if (!p.payment_date) return false;
    const pd = new Date(p.payment_date);
    return pd.getFullYear() === year && pd.getMonth() === monthIdx;
  });

  const actualTotal = monthPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const efficiencyPct = expectedTotal > 0 ? Math.min(100, (actualTotal / expectedTotal) * 100) : 0;

  const paidCount    = monthSchedules.filter(s => s.status === 'paid').length;
  const partialCount = monthSchedules.filter(s => s.status === 'partial').length;
  const overdueCount = monthSchedules.filter(s => s.status === 'overdue').length;
  const pendingCount = monthSchedules.filter(s => s.status === 'pending').length;

  return {
    expectedTotal,
    actualTotal,
    efficiencyPct,
    onTimeCount: paidCount,
    lateCount: partialCount,
    missedCount: overdueCount + pendingCount,
  };
}

// ── Borrower-wise report ───────────────────────────────────────────────────

/**
 * Aggregate loan + payment data by borrower name.
 * Sorted by outstanding amount descending.
 */
export function getBorrowerWiseReport(
  loans: any[],
  payments: any[],
): BorrowerReportRow[] {
  const map: Record<string, BorrowerReportRow> = {};

  for (const loan of loans) {
    const key = loan.borrower_name?.trim().toLowerCase() ?? 'unknown';
    if (!map[key]) {
      map[key] = {
        borrowerName: loan.borrower_name,
        totalBorrowed: 0,
        totalPaid: 0,
        outstanding: 0,
        lastPaymentDate: null,
        loanCount: 0,
      };
    }
    map[key].totalBorrowed += Number(loan.principal || 0);
    map[key].loanCount += 1;
  }

  for (const payment of payments) {
    const loan = loans.find(l => l.id === payment.loan_id);
    if (!loan) continue;
    const key = loan.borrower_name?.trim().toLowerCase() ?? 'unknown';
    if (!map[key]) continue;
    map[key].totalPaid += Number(payment.amount || 0);

    // Track most recent payment date
    if (!map[key].lastPaymentDate || payment.payment_date > map[key].lastPaymentDate!) {
      map[key].lastPaymentDate = payment.payment_date;
    }
  }

  // Compute outstanding
  for (const row of Object.values(map)) {
    row.outstanding = Math.max(0, row.totalBorrowed - row.totalPaid);
  }

  return Object.values(map).sort((a, b) => b.outstanding - a.outstanding);
}
