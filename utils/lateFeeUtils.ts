/**
 * lateFeeUtils.ts
 * Utilities for calculating late fees on overdue installments.
 *
 * late_fee_type:
 *   'none'       — no late fee
 *   'flat'       — fixed amount × days overdue
 *   'percentage' — (expected_amount × rate / 100) × days overdue
 */

/** Returns how many days the installment is past its due date (0 if not overdue). */
function daysOverdue(dueDateStr: string): number {
  const due = new Date(dueDateStr);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = today.getTime() - due.getTime();
  return diff > 0 ? Math.floor(diff / 86400000) : 0;
}

/**
 * Calculate late fee for a single overdue installment.
 *
 * @param loan         - The loan record (must have late_fee_type and late_fee_value)
 * @param installment  - A payment_schedule row (must have due_date and expected_amount)
 * @returns            Late fee amount in currency units (0 if not applicable)
 */
export function calculateLateFee(loan: any, installment: any): number {
  const type: string = loan.late_fee_type ?? 'none';
  const value: number = Number(loan.late_fee_value ?? 0);
  if (type === 'none' || value === 0) return 0;

  const days = daysOverdue(installment.due_date);
  if (days <= 0) return 0;

  const expectedAmount = Number(installment.expected_amount ?? 0);

  if (type === 'flat') {
    return value * days;
  }

  if (type === 'percentage') {
    return (expectedAmount * value / 100) * days;
  }

  return 0;
}

/**
 * Sum late fees across all provided overdue installments.
 *
 * @param loan                - The loan record
 * @param overdueInstallments - Array of payment_schedule rows that are overdue
 * @returns                   Total accumulated late fees
 */
export function getTotalLateFees(loan: any, overdueInstallments: any[]): number {
  return overdueInstallments.reduce((sum, inst) => sum + calculateLateFee(loan, inst), 0);
}
