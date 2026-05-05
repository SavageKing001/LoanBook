import { supabase } from '../lib/supabase';

function parseDurationMonths(duration: string | null | undefined): number {
  if (!duration) return 12;
  const match = duration.trim().match(/^(\d+)\s*(\w+)?/);
  if (!match) return 12;
  const num = parseInt(match[1], 10);
  if (isNaN(num) || num <= 0) return 12;
  const unit = (match[2] || 'months').toLowerCase();
  if (unit.startsWith('year')) return num * 12;
  if (unit.startsWith('day')) return Math.max(1, Math.ceil(num / 30));
  return num;
}

function getMonthlyRate(loan: any): number {
  const rate = Number(loan.interest_rate);
  if (loan.rate_frequency === 'yearly') return rate / 12 / 100;
  return rate / 100;
}

// Adds months safely — respects end-of-month boundaries (Jan 31 + 1 = Feb 28/29)
function addMonths(date: Date, months: number): Date {
  const y = date.getFullYear();
  const m = date.getMonth() + months;
  const d = date.getDate();
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(d, lastDay));
}

function toDateStr(date: Date): string {
  return date.toISOString().split('T')[0];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function generateSchedule(loan: any): any[] {
  if (!loan?.id || !loan?.start_date) return [];

  const startDate = new Date(loan.start_date);
  const userId = loan.user_id;
  const loanType = loan.loan_type; // 'loan' | 'rental' | 'business'
  const schedule: any[] = [];

  // ── RENTAL ───────────────────────────────────────────────────────────────
  if (loanType === 'rental') {
    const nMonths = Math.max(1, parseDurationMonths(loan.duration));
    const monthlyRent = Number(loan.interest_rate); // monthly rent stored in interest_rate
    const freq = (loan.rate_frequency || 'monthly').toLowerCase();

    let stepMonths = 1;
    let paymentAmount = monthlyRent;
    if (freq === 'quarterly') { stepMonths = 3; paymentAmount = monthlyRent * 3; }
    else if (freq === 'yearly') { stepMonths = 12; paymentAmount = monthlyRent * 12; }

    const totalInstallments = Math.max(1, Math.ceil(nMonths / stepMonths));
    for (let i = 0; i < totalInstallments; i++) {
      schedule.push({
        loan_id: loan.id,
        user_id: userId,
        installment_number: i + 1,
        due_date: toDateStr(addMonths(startDate, (i + 1) * stepMonths)),
        expected_amount: round2(paymentAmount),
        principal_component: 0,
        interest_component: round2(paymentAmount),
        status: 'pending',
      });
    }
    return schedule;
  }

  // ── LOAN / BUSINESS ───────────────────────────────────────────────────────
  const principal = Number(loan.principal);
  const nMonths = Math.max(1, parseDurationMonths(loan.duration));
  const monthlyRate = getMonthlyRate(loan);
  const repaymentType = (loan.repayment_type || '').toLowerCase();

  // BULLET / LUMP SUM — single payment at end
  if (repaymentType === 'bullet' || repaymentType === 'lump sum') {
    const dueDate = addMonths(startDate, nMonths);
    let totalInterest: number;
    if (loan.interest_type === 'compound') {
      totalInterest = principal * (Math.pow(1 + monthlyRate, nMonths) - 1);
    } else {
      totalInterest = principal * monthlyRate * nMonths;
    }
    totalInterest = Math.max(0, round2(totalInterest));
    schedule.push({
      loan_id: loan.id,
      user_id: userId,
      installment_number: 1,
      due_date: toDateStr(dueDate),
      expected_amount: round2(principal + totalInterest),
      principal_component: principal,
      interest_component: totalInterest,
      status: 'pending',
    });
    return schedule;
  }

  // INTEREST ONLY — monthly interest, principal bullet at last installment
  if (repaymentType === 'interest only') {
    const monthlyInterest = round2(principal * monthlyRate);
    for (let i = 0; i < nMonths; i++) {
      const isLast = i === nMonths - 1;
      schedule.push({
        loan_id: loan.id,
        user_id: userId,
        installment_number: i + 1,
        due_date: toDateStr(addMonths(startDate, i + 1)),
        expected_amount: isLast ? round2(monthlyInterest + principal) : monthlyInterest,
        principal_component: isLast ? principal : 0,
        interest_component: monthlyInterest,
        status: 'pending',
      });
    }
    return schedule;
  }

  // EMI — equal monthly installments
  if (repaymentType === 'emi') {
    if (monthlyRate === 0) {
      // Zero-interest: divide principal equally
      const emi = round2(principal / nMonths);
      for (let i = 0; i < nMonths; i++) {
        schedule.push({
          loan_id: loan.id,
          user_id: userId,
          installment_number: i + 1,
          due_date: toDateStr(addMonths(startDate, i + 1)),
          expected_amount: emi,
          principal_component: emi,
          interest_component: 0,
          status: 'pending',
        });
      }
      return schedule;
    }

    if (loan.interest_type === 'simple') {
      // Flat rate: total interest split equally
      const totalInterest = principal * monthlyRate * nMonths;
      const emi = round2((principal + totalInterest) / nMonths);
      const principalPerMonth = round2(principal / nMonths);
      const interestPerMonth = round2(totalInterest / nMonths);
      for (let i = 0; i < nMonths; i++) {
        schedule.push({
          loan_id: loan.id,
          user_id: userId,
          installment_number: i + 1,
          due_date: toDateStr(addMonths(startDate, i + 1)),
          expected_amount: emi,
          principal_component: principalPerMonth,
          interest_component: interestPerMonth,
          status: 'pending',
        });
      }
      return schedule;
    }

    // Reducing balance (compound) — standard EMI formula
    const emi = round2(
      (principal * monthlyRate * Math.pow(1 + monthlyRate, nMonths)) /
      (Math.pow(1 + monthlyRate, nMonths) - 1)
    );
    let outstanding = principal;
    for (let i = 0; i < nMonths; i++) {
      const interestComp = round2(outstanding * monthlyRate);
      const principalComp = round2(emi - interestComp);
      outstanding = Math.max(0, outstanding - principalComp);
      schedule.push({
        loan_id: loan.id,
        user_id: userId,
        installment_number: i + 1,
        due_date: toDateStr(addMonths(startDate, i + 1)),
        expected_amount: emi,
        principal_component: principalComp,
        interest_component: interestComp,
        status: 'pending',
      });
    }
    return schedule;
  }

  // Fallback: treat as interest-only with no principal recovery
  const monthlyInterest = round2(principal * monthlyRate);
  for (let i = 0; i < nMonths; i++) {
    schedule.push({
      loan_id: loan.id,
      user_id: userId,
      installment_number: i + 1,
      due_date: toDateStr(addMonths(startDate, i + 1)),
      expected_amount: monthlyInterest,
      principal_component: 0,
      interest_component: monthlyInterest,
      status: 'pending',
    });
  }
  return schedule;
}

// Delete existing schedule for loan and insert freshly generated one.
// Wrapped in try/catch so it never breaks the primary loan save.
export async function saveSchedule(loan: any): Promise<void> {
  try {
    await supabase.from('payment_schedule').delete().eq('loan_id', loan.id);
    const schedule = generateSchedule(loan);
    if (schedule.length === 0) return;
    const { error } = await supabase.from('payment_schedule').insert(schedule);
    if (error) throw error;
  } catch (e) {
    console.error('[scheduleUtils] saveSchedule error:', e);
  }
}

// Match payments to installments by month/year, update statuses in Supabase.
export async function syncScheduleStatus(
  loanId: string,
  payments: any[],
  schedule: any[]
): Promise<void> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const updates: Array<{ id: string; status: string }> = [];

  for (const inst of schedule) {
    const dueDate = new Date(inst.due_date);
    const month = dueDate.getMonth();
    const year = dueDate.getFullYear();

    const totalPaid = payments
      .filter(p => {
        const d = new Date(p.payment_date);
        return d.getMonth() === month && d.getFullYear() === year;
      })
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    let newStatus: string;
    if (totalPaid >= inst.expected_amount) {
      newStatus = 'paid';
    } else if (totalPaid > 0) {
      newStatus = 'partial';
    } else if (dueDate < today) {
      newStatus = 'overdue';
    } else {
      newStatus = 'pending';
    }

    if (newStatus !== inst.status) {
      updates.push({ id: inst.id, status: newStatus });
    }
  }

  for (const u of updates) {
    await supabase
      .from('payment_schedule')
      .update({ status: u.status })
      .eq('id', u.id);
  }
}

// Batch-marks all past-due pending/partial rows as 'overdue' for a user.
// Call once on app launch after session is confirmed.
export async function syncOverdueStatuses(userId: string): Promise<void> {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data: rows } = await supabase
      .from('payment_schedule')
      .select('id')
      .eq('user_id', userId)
      .in('status', ['pending', 'partial'])
      .lt('due_date', today);
    if (!rows || rows.length === 0) return;
    const ids = rows.map((r: any) => r.id);
    await supabase.from('payment_schedule').update({ status: 'overdue' }).in('id', ids);
  } catch (e) {
    console.error('[scheduleUtils] syncOverdueStatuses error:', e);
  }
}
