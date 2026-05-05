export type LoanClassification = {
  loanId: string;
  classification: 'overdue' | 'due_soon' | 'on_track' | 'completed';
  daysOverdue: number;
  nextDueDate: string | null;
  overdueAmount: number;
  daysToDue: number | null;
};

// Returns a map from loan.id → classification data.
// `schedules` = all payment_schedule rows for the current user.
// For loans without schedule rows, falls back to a naive 30-day check.
export function classifyLoans(
  loans: any[],
  schedules: any[],
): Record<string, LoanClassification> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  const result: Record<string, LoanClassification> = {};

  for (const loan of loans) {
    if (loan.status === 'closed') {
      result[loan.id] = { loanId: loan.id, classification: 'completed', daysOverdue: 0, nextDueDate: null, overdueAmount: 0, daysToDue: null };
      continue;
    }

    const loanSchedule = schedules.filter(s => s.loan_id === loan.id);

    // ── No schedule rows: naive 30-day fallback ───────────────────────────
    if (loanSchedule.length === 0) {
      const daysSince = Math.floor((todayMs - new Date(loan.start_date).getTime()) / 86400000);
      if (daysSince > 30) {
        result[loan.id] = { loanId: loan.id, classification: 'overdue', daysOverdue: daysSince - 30, nextDueDate: null, overdueAmount: 0, daysToDue: null };
      } else if (daysSince >= 23) {
        result[loan.id] = { loanId: loan.id, classification: 'due_soon', daysOverdue: 0, nextDueDate: null, overdueAmount: 0, daysToDue: 30 - daysSince };
      } else {
        result[loan.id] = { loanId: loan.id, classification: 'on_track', daysOverdue: 0, nextDueDate: null, overdueAmount: 0, daysToDue: 30 - daysSince };
      }
      continue;
    }

    // ── Overdue installments ──────────────────────────────────────────────
    const overdueRows = loanSchedule
      .filter(s => {
        const d = new Date(s.due_date);
        d.setHours(0, 0, 0, 0);
        return d.getTime() < todayMs && (s.status === 'pending' || s.status === 'partial' || s.status === 'overdue');
      })
      .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());

    if (overdueRows.length > 0) {
      const earliest = overdueRows[0];
      const earlyMs = new Date(earliest.due_date).setHours(0, 0, 0, 0);
      const daysOverdue = Math.floor((todayMs - earlyMs) / 86400000);
      const overdueAmount = overdueRows.reduce((sum, s) => sum + Number(s.expected_amount || 0), 0);
      result[loan.id] = { loanId: loan.id, classification: 'overdue', daysOverdue, nextDueDate: earliest.due_date, overdueAmount, daysToDue: null };
      continue;
    }

    // ── Next pending installment ──────────────────────────────────────────
    const nextPending = loanSchedule
      .filter(s => s.status === 'pending')
      .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime())[0];

    if (nextPending) {
      const dueMs = new Date(nextPending.due_date).setHours(0, 0, 0, 0);
      const daysToDue = Math.floor((dueMs - todayMs) / 86400000);
      result[loan.id] = {
        loanId: loan.id,
        classification: daysToDue <= 7 ? 'due_soon' : 'on_track',
        daysOverdue: 0,
        nextDueDate: nextPending.due_date,
        overdueAmount: 0,
        daysToDue,
      };
    } else {
      // All installments paid
      result[loan.id] = { loanId: loan.id, classification: 'on_track', daysOverdue: 0, nextDueDate: null, overdueAmount: 0, daysToDue: null };
    }
  }

  return result;
}

// Convenience: border color for a loan card based on its classification.
export function classificationBorderColor(cls: LoanClassification | undefined): string {
  if (!cls) return 'transparent';
  switch (cls.classification) {
    case 'overdue':   return '#EF4444';
    case 'due_soon':  return '#EAB308';
    case 'on_track':  return '#22C55E';
    default:          return 'transparent';
  }
}
