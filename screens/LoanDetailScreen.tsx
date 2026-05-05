import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  ActivityIndicator, Modal, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function getMonthsBetween(startDate: string) {
  const start = new Date(startDate);
  const today = new Date();
  const months = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cur <= today) {
    months.push(new Date(cur));
    cur.setMonth(cur.getMonth() + 1);
  }
  return months;
}

function formatMonth(date: Date) {
  return date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

function getCurrentMonthLabel() {
  return new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

type MonthStatus = 'paid' | 'current' | 'overdue' | 'future';

function getMonthStatus(month: Date, paidMonths: string[]): MonthStatus {
  const label = formatMonth(month);
  if (paidMonths.includes(label)) return 'paid';
  const today = new Date();
  const isCurrentMonth =
    month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
  if (isCurrentMonth) return 'current';
  if (month > today) return 'future';
  return 'overdue';
}

function ConfirmModal({ visible, title, message, onConfirm, onCancel, confirmText = 'Confirm', danger = false }: any) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={confirmStyles.overlay}>
        <View style={confirmStyles.box}>
          <Text style={confirmStyles.title}>{title}</Text>
          <Text style={confirmStyles.message}>{message}</Text>
          <View style={confirmStyles.buttons}>
            <TouchableOpacity style={confirmStyles.cancelBtn} onPress={onCancel}>
              <Text style={confirmStyles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[confirmStyles.confirmBtn, danger && confirmStyles.dangerBtn]} onPress={onConfirm}>
              <Text style={[confirmStyles.confirmText, danger && confirmStyles.dangerText]}>{confirmText}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const confirmStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  box: { backgroundColor: COLORS.card, borderRadius: 20, padding: 24, width: '100%', borderWidth: 1, borderColor: COLORS.cardBorder },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  message: { color: COLORS.muted, fontSize: 14, lineHeight: 22, marginBottom: 24 },
  buttons: { flexDirection: 'row', gap: 12 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#1A1A1A', alignItems: 'center' },
  cancelText: { color: COLORS.white, fontWeight: '600' },
  confirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.gold, alignItems: 'center' },
  confirmText: { color: '#000', fontWeight: '800' },
  dangerBtn: { backgroundColor: COLORS.redBg, borderWidth: 1, borderColor: COLORS.red },
  dangerText: { color: COLORS.red },
});

export default function LoanDetailScreen({ route, navigation }: any) {
  const { loan: initialLoan } = route.params;
  const [loan, setLoan] = useState(initialLoan);
  const [paidMonths, setPaidMonths] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [pendingPaymentMonth, setPendingPaymentMonth] = useState<string | null>(null);
  const [nextInstallment, setNextInstallment] = useState<any | null>(null);
  const [scheduleAllPaid, setScheduleAllPaid] = useState(false);
  const [overdueInfo, setOverdueInfo] = useState<{
    isOverdue: boolean; isDueSoon: boolean;
    daysOverdue: number; daysToDue: number;
    overdueAmount: number; dueSoonAmount: number;
  } | null>(null);

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) { setLoading(false); return; }

      const { data: freshLoan } = await supabase
        .from('loans')
        .select('*')
        .eq('id', loan.id)
        .eq('user_id', user.id)
        .single();
      if (freshLoan) setLoan(freshLoan);
      const { data: payments } = await supabase
        .from('payments')
        .select('*')
        .eq('loan_id', loan.id)
        .eq('user_id', user.id);
      setPaidMonths((payments || []).map((p: any) => p.note));

      // Load next due installment from payment_schedule
      const { data: schedData } = await supabase
        .from('payment_schedule')
        .select('*')
        .eq('loan_id', loan.id)
        .eq('user_id', user.id)
        .order('due_date');
      const sched = schedData || [];
      if (sched.length > 0) {
        const next = sched.find((s: any) => s.status === 'pending' || s.status === 'overdue' || s.status === 'partial');
        setNextInstallment(next || null);
        setScheduleAllPaid(!next);

        const todayMs = new Date().setHours(0, 0, 0, 0);
        const overdueRows = sched
          .filter((s: any) => {
            const d = new Date(s.due_date); d.setHours(0, 0, 0, 0);
            return d.getTime() < todayMs && (s.status === 'pending' || s.status === 'partial' || s.status === 'overdue');
          })
          .sort((a: any, b: any) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());

        if (overdueRows.length > 0) {
          const earlyMs = new Date(overdueRows[0].due_date).setHours(0, 0, 0, 0);
          setOverdueInfo({
            isOverdue: true, isDueSoon: false,
            daysOverdue: Math.floor((todayMs - earlyMs) / 86400000),
            daysToDue: 0,
            overdueAmount: overdueRows.reduce((s: number, r: any) => s + Number(r.expected_amount || 0), 0),
            dueSoonAmount: 0,
          });
        } else {
          const np = sched.find((s: any) => {
            const d = new Date(s.due_date); d.setHours(0, 0, 0, 0);
            return d.getTime() >= todayMs && s.status === 'pending';
          });
          if (np) {
            const daysToDue = Math.floor((new Date(np.due_date).setHours(0, 0, 0, 0) - todayMs) / 86400000);
            if (daysToDue <= 7) {
              setOverdueInfo({ isOverdue: false, isDueSoon: true, daysOverdue: 0, daysToDue, overdueAmount: 0, dueSoonAmount: Number(np.expected_amount || 0) });
            } else {
              setOverdueInfo(null);
            }
          } else {
            setOverdueInfo(null);
          }
        }
      } else {
        setNextInstallment(null);
        setScheduleAllPaid(false);
        setOverdueInfo(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkPaid = async (monthLabel: string) => {
    const user = await getCurrentUser();
    if (!user) return;
    if (paidMonths.includes(monthLabel)) return;
    try {
      const monthly = calcMonthly(loan);
      await supabase.from('payments').insert([{
        loan_id: loan.id,
        amount: monthly,
        payment_date: new Date().toISOString().split('T')[0],
        note: monthLabel,
        user_id: user.id,
      }]);
      setPaidMonths(prev => [...prev, monthLabel]);
    } catch (e) {
      console.error(e);
    }
  };

  const confirmPayment = async () => {
    if (!pendingPaymentMonth) return;
    const monthLabel = pendingPaymentMonth;
    setPendingPaymentMonth(null);
    await handleMarkPaid(monthLabel);
  };

  const handleDelete = async () => {
    setActionLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) return;
      await supabase.from('payments').delete().eq('loan_id', loan.id).eq('user_id', user.id);
      await supabase.from('loans').delete().eq('id', loan.id).eq('user_id', user.id);
      navigation.goBack();
    } catch (e) {
      console.error(e);
    } finally {
      setActionLoading(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleFinish = async () => {
    setActionLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) return;
      await supabase.from('loans').update({ status: 'closed' }).eq('id', loan.id).eq('user_id', user.id);
      setLoan({ ...loan, status: 'closed' });
    } catch (e) {
      console.error(e);
    } finally {
      setActionLoading(false);
      setShowFinishConfirm(false);
    }
  };

  const handleWhatsApp = () => {
    const rawPhone = loan.phone?.replace(/\D/g, '') || '';
    if (!rawPhone) return;
    const monthly = calcMonthly(loan);
    const message = `Hi ${loan.borrower_name}, this is a friendly reminder that your monthly interest payment of ₹${monthly.toLocaleString()} is due for your loan of ₹${loan.principal.toLocaleString()}. Please make the payment at your earliest convenience. Thank you! 🙏`;
    const url = `whatsapp://send?phone=${rawPhone}&text=${encodeURIComponent(message)}`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`);
    });
  };

  const monthly = calcMonthly(loan);
  const months = getMonthsBetween(loan.start_date);
  const totalCollected = paidMonths.length * monthly;
  const daysSince = Math.floor((new Date().getTime() - new Date(loan.start_date).getTime()) / (1000 * 60 * 60 * 24));

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator color={COLORS.gold} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ConfirmModal
        visible={showDeleteConfirm}
        title="Delete Loan?"
        message={`This will permanently delete the loan for ${loan.borrower_name} and all payment history. This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        confirmText="Delete"
        danger
      />
      <ConfirmModal
        visible={showFinishConfirm}
        title="Mark as Finished?"
        message={`This will mark the loan for ${loan.borrower_name} as closed. You can still view the history.`}
        onConfirm={handleFinish}
        onCancel={() => setShowFinishConfirm(false)}
        confirmText="Finish Loan"
      />
      <ConfirmModal
        visible={!!pendingPaymentMonth}
        title={`Mark ${pendingPaymentMonth} as paid?`}
        message={`Record interest payment of ₹${monthly.toLocaleString()} for ${pendingPaymentMonth}`}
        onConfirm={confirmPayment}
        onCancel={() => setPendingPaymentMonth(null)}
        confirmText="Mark Paid"
      />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{loan.borrower_name}</Text>
        <TouchableOpacity style={styles.menuBtn} onPress={() => setShowMenu(!showMenu)}>
          <Text style={styles.menuIcon}>⋯</Text>
        </TouchableOpacity>
      </View>

      {/* Dropdown menu */}
      {showMenu && (
        <View style={styles.menu}>
          <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); navigation.navigate('EditLoan', { loan }); }}>
            <Text style={styles.menuItemText}>✏️ Edit Loan</Text>
          </TouchableOpacity>
          {loan.status !== 'closed' && (
            <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); setShowFinishConfirm(true); }}>
              <Text style={styles.menuItemText}>✅ Mark as Finished</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); navigation.navigate('PaymentSchedule', { loanId: loan.id, borrowerName: loan.borrower_name }); }}>
            <Text style={styles.menuItemText}>📅 View Schedule</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); navigation.navigate('PaymentHistory', { loanId: loan.id, borrowerName: loan.borrower_name }); }}>
            <Text style={styles.menuItemText}>📋 Payment History</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.menuItem, styles.menuItemDanger]} onPress={() => { setShowMenu(false); setShowDeleteConfirm(true); }}>
            <Text style={[styles.menuItemText, { color: COLORS.red }]}>🗑️ Delete Loan</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* Status Banner */}
        <View style={[styles.statusBanner, loan.status === 'closed' ? styles.statusBannerClosed : styles.statusBannerActive]}>
          <Text style={styles.statusBannerText}>
            {loan.status === 'closed' ? '✅ Loan Closed' : `🟢 Active • Day ${daysSince}`}
          </Text>
        </View>

        {/* Main stats */}
        <View style={styles.mainCard}>
          <View style={styles.mainCardRow}>
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>Principal</Text>
              <Text style={styles.mainStatValue}>₹{loan.principal?.toLocaleString()}</Text>
            </View>
            <View style={styles.mainStatDivider} />
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>Interest Rate</Text>
              <Text style={styles.mainStatValue}>{loan.interest_rate}% / {loan.rate_frequency === 'monthly' ? 'mo' : 'yr'}</Text>
            </View>
            <View style={styles.mainStatDivider} />
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>Per Month</Text>
              <Text style={[styles.mainStatValue, { color: COLORS.gold }]}>₹{monthly.toLocaleString()}</Text>
            </View>
          </View>
        </View>

        {/* Info row */}
        <View style={styles.infoRow}>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Start Date</Text>
            <Text style={styles.infoValue}>{new Date(loan.start_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Type</Text>
            <Text style={styles.infoValue}>{loan.interest_type}</Text>
          </View>
          {loan.duration && (
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Duration</Text>
              <Text style={styles.infoValue}>{loan.duration}</Text>
            </View>
          )}
        </View>

        {/* Collected summary */}
        <View style={styles.collectedCard}>
          <View>
            <Text style={styles.collectedLabel}>Total Collected</Text>
            <Text style={styles.collectedValue}>₹{totalCollected.toLocaleString()}</Text>
          </View>
          <View style={styles.collectedRight}>
            <Text style={styles.paidCount}>{paidMonths.length} / {months.length}</Text>
            <Text style={styles.paidCountLabel}>months paid</Text>
          </View>
        </View>

        {/* WhatsApp Reminder Button */}
        {loan.phone && loan.status !== 'closed' && (
          <TouchableOpacity style={styles.whatsappBtn} onPress={handleWhatsApp}>
            <Text style={styles.whatsappIcon}>💬</Text>
            <Text style={styles.whatsappText}>Send WhatsApp Reminder</Text>
            <Text style={styles.whatsappArrow}>→</Text>
          </TouchableOpacity>
        )}

        {/* Monthly tracker */}
        {loan.status !== 'closed' && (
          <>
            {overdueInfo?.isOverdue && (
              <View style={styles.alertBannerRed}>
                <Text style={styles.alertBannerRedText}>
                  ⚠️  {overdueInfo.daysOverdue} day{overdueInfo.daysOverdue !== 1 ? 's' : ''} overdue — ₹{overdueInfo.overdueAmount.toLocaleString()} pending
                </Text>
              </View>
            )}
            {overdueInfo?.isDueSoon && (
              <View style={styles.alertBannerYellow}>
                <Text style={styles.alertBannerYellowText}>
                  📅  Due in {overdueInfo.daysToDue} day{overdueInfo.daysToDue !== 1 ? 's' : ''} — ₹{overdueInfo.dueSoonAmount.toLocaleString()}
                </Text>
              </View>
            )}
            <Text style={styles.sectionTitle}>Monthly Interest Tracker</Text>
            <View style={styles.monthsGrid}>
              {months.map((month, i) => {
                const label = formatMonth(month);
                const status = getMonthStatus(month, paidMonths);
                const isDisabled = status === 'paid' || status === 'future';

                const rowStyle = [
                  styles.monthRow,
                  status === 'paid' && styles.monthRowPaid,
                  status === 'current' && styles.monthRowCurrent,
                  status === 'overdue' && styles.monthRowOverdue,
                  status === 'future' && styles.monthRowFuture,
                ];

                const checkboxStyle = [
                  styles.checkbox,
                  status === 'paid' && styles.checkboxPaid,
                  status === 'current' && styles.checkboxCurrent,
                  status === 'overdue' && styles.checkboxOverdue,
                  status === 'future' && styles.checkboxFuture,
                ];

                return (
                  <TouchableOpacity
                    key={i}
                    style={rowStyle}
                    onPress={() => !isDisabled && setPendingPaymentMonth(label)}
                    disabled={isDisabled}
                    activeOpacity={isDisabled ? 1 : 0.7}
                  >
                    {/* Checkbox */}
                    <View style={checkboxStyle}>
                      {status === 'paid' && (
                        <Text style={styles.checkboxCheckmark}>✓</Text>
                      )}
                      {status === 'overdue' && (
                        <View style={styles.overdueDot} />
                      )}
                    </View>

                    {/* Month label */}
                    <Text style={[
                      styles.monthLabel,
                      status === 'paid' && styles.monthLabelPaid,
                      status === 'current' && styles.monthLabelCurrent,
                      status === 'overdue' && styles.monthLabelOverdue,
                      status === 'future' && styles.monthLabelFuture,
                    ]}>
                      {label}
                    </Text>

                    {/* Right side */}
                    <View style={styles.monthRight}>
                      {status === 'paid' && (
                        <Text style={styles.paidLabel}>✓ Paid</Text>
                      )}
                      {status === 'current' && (
                        <Text style={styles.currentAmount}>₹{monthly.toLocaleString()}</Text>
                      )}
                      {status === 'overdue' && (
                        <Text style={styles.overdueLabel}>Overdue</Text>
                      )}
                      {status === 'future' && (
                        <Text style={styles.futureAmount}>₹{monthly.toLocaleString()}</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Next due / all paid pill */}
            {nextInstallment ? (
              <View style={[
                styles.nextDuePill,
                nextInstallment.status === 'overdue' && styles.nextDuePillOverdue,
              ]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nextDueLabel}>Next due</Text>
                  <Text style={styles.nextDueDate}>
                    {new Date(nextInstallment.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.nextDueAmount}>₹{Number(nextInstallment.expected_amount).toLocaleString()}</Text>
                  {nextInstallment.status === 'overdue' && (
                    <View style={styles.overdueBadge}>
                      <Text style={styles.overdueBadgeText}>Overdue</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : scheduleAllPaid ? (
              <View style={styles.allPaidPill}>
                <Text style={styles.allPaidText}>✓ All installments paid</Text>
              </View>
            ) : null}
          </>
        )}

        {loan.notes ? (
          <View style={styles.notesCard}>
            <Text style={styles.notesLabel}>Notes</Text>
            <Text style={styles.notesText}>{loan.notes}</Text>
          </View>
        ) : null}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder, gap: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  backArrow: { color: COLORS.white, fontSize: 18 },
  headerTitle: { flex: 1, color: COLORS.white, fontSize: 18, fontWeight: '700' },
  menuBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  menuIcon: { color: COLORS.white, fontSize: 20 },
  menu: { position: 'absolute', top: 70, right: 16, backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.cardBorder, zIndex: 100, minWidth: 200, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 10, elevation: 10 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  menuItemDanger: { borderBottomWidth: 0 },
  menuItemText: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
  container: { flex: 1, paddingHorizontal: 16 },
  statusBanner: { borderRadius: 12, padding: 12, marginTop: 16, marginBottom: 12, alignItems: 'center' },
  statusBannerActive: { backgroundColor: COLORS.greenBg, borderWidth: 1, borderColor: COLORS.green + '40' },
  statusBannerClosed: { backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: COLORS.cardBorder },
  statusBannerText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  mainCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: COLORS.cardBorder },
  mainCardRow: { flexDirection: 'row', alignItems: 'center' },
  mainStat: { flex: 1, alignItems: 'center' },
  mainStatLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 6 },
  mainStatValue: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  mainStatDivider: { width: 1, height: 36, backgroundColor: COLORS.cardBorder },
  infoRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  infoCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.cardBorder },
  infoLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 4 },
  infoValue: { color: COLORS.white, fontSize: 13, fontWeight: '600' },
  collectedCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: COLORS.gold + '30', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  collectedLabel: { color: COLORS.muted, fontSize: 11, marginBottom: 4 },
  collectedValue: { color: COLORS.gold, fontSize: 24, fontWeight: '800' },
  collectedRight: { alignItems: 'flex-end' },
  paidCount: { color: COLORS.white, fontSize: 20, fontWeight: '800' },
  paidCountLabel: { color: COLORS.muted, fontSize: 11 },
  whatsappBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0A2A1A', borderRadius: 14, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: '#25D36640', gap: 12 },
  whatsappIcon: { fontSize: 24 },
  whatsappText: { flex: 1, color: '#25D366', fontWeight: '700', fontSize: 15 },
  whatsappArrow: { color: '#25D366', fontSize: 18, fontWeight: '700' },
  sectionTitle: { color: COLORS.white, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  monthsGrid: { gap: 8, marginBottom: 20 },

  // Month row base
  monthRow: {
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  monthRowPaid: { backgroundColor: '#041A08', borderColor: COLORS.green + '50' },
  monthRowCurrent: { backgroundColor: COLORS.card, borderColor: COLORS.gold },
  monthRowOverdue: { backgroundColor: COLORS.redBg, borderColor: COLORS.red + '60' },
  monthRowFuture: { backgroundColor: '#0A0A0A', borderColor: '#1A1A1A' },

  // Checkbox
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxPaid: { backgroundColor: COLORS.green },
  checkboxCurrent: { borderWidth: 2, borderColor: COLORS.gold, backgroundColor: 'transparent' },
  checkboxOverdue: { borderWidth: 2, borderColor: COLORS.red, backgroundColor: 'transparent' },
  checkboxFuture: { borderWidth: 1, borderColor: '#333', backgroundColor: 'transparent' },
  checkboxCheckmark: { color: '#000', fontSize: 13, fontWeight: '800' },
  overdueDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.red },

  // Month label
  monthLabel: { flex: 1, fontSize: 14, fontWeight: '600' },
  monthLabelPaid: { color: COLORS.green },
  monthLabelCurrent: { color: COLORS.white },
  monthLabelOverdue: { color: COLORS.white },
  monthLabelFuture: { color: '#444' },

  // Right side labels
  monthRight: { alignItems: 'flex-end' },
  paidLabel: { color: COLORS.green, fontSize: 13, fontWeight: '700' },
  currentAmount: { color: COLORS.gold, fontSize: 13, fontWeight: '700' },
  overdueLabel: { color: COLORS.red, fontSize: 13, fontWeight: '700' },
  futureAmount: { color: '#444', fontSize: 13 },

  notesCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 12 },
  notesLabel: { color: COLORS.muted, fontSize: 11, marginBottom: 6 },
  notesText: { color: COLORS.white, fontSize: 14, lineHeight: 22 },

  alertBannerRed: {
    backgroundColor: '#1C0000', borderRadius: 12, padding: 14,
    borderWidth: 1, borderLeftWidth: 3, borderColor: '#EF444430', borderLeftColor: '#EF4444',
    marginBottom: 12,
  },
  alertBannerRedText: { color: '#EF4444', fontSize: 13, fontWeight: '700' },
  alertBannerYellow: {
    backgroundColor: '#1C1400', borderRadius: 12, padding: 14,
    borderWidth: 1, borderLeftWidth: 3, borderColor: '#EAB30830', borderLeftColor: '#EAB308',
    marginBottom: 12,
  },
  alertBannerYellowText: { color: '#EAB308', fontSize: 13, fontWeight: '700' },

  nextDuePill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.gold + '50', marginBottom: 12,
  },
  nextDuePillOverdue: { borderColor: COLORS.red + '60', backgroundColor: COLORS.redBg },
  nextDueLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 3 },
  nextDueDate: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  nextDueAmount: { color: COLORS.gold, fontSize: 16, fontWeight: '800' },
  overdueBadge: {
    backgroundColor: COLORS.redBg, borderRadius: 6, borderWidth: 1,
    borderColor: COLORS.red + '60', paddingHorizontal: 8, paddingVertical: 2,
  },
  overdueBadgeText: { color: COLORS.red, fontSize: 11, fontWeight: '700' },
  allPaidPill: {
    backgroundColor: COLORS.greenBg, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.green + '40', alignItems: 'center',
    marginBottom: 12,
  },
  allPaidText: { color: COLORS.green, fontSize: 14, fontWeight: '700' },
});
