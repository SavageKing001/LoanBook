import React, { useState, useCallback, useRef } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  ActivityIndicator, Modal, Linking, Platform, Animated,
} from 'react-native';
import { exportLoanPDF } from '../utils/exportUtils';
import { getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { useFreemium } from '../hooks/useFreemium';
import UpgradeModal from '../components/UpgradeModal';
import { sendSMSReminder, normalizePhone } from '../utils/smsUtils';
import { getTotalLateFees } from '../utils/lateFeeUtils';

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
              <Text style={confirmStyles.cancelText}>{t('common.cancel')}</Text>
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

function SMSConfirmModal({ visible, phone, message, onConfirm, onCancel, sending }: any) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={confirmStyles.overlay}>
        <View style={confirmStyles.box}>
          <Text style={confirmStyles.title}>📱 Send SMS Reminder</Text>
          <Text style={[confirmStyles.message, { marginBottom: 10 }]}>To: {phone}</Text>
          <View style={smsStyles.previewBox}>
            <Text style={smsStyles.previewText}>{message}</Text>
          </View>
          <View style={[confirmStyles.buttons, { marginTop: 20 }]}>
            <TouchableOpacity style={confirmStyles.cancelBtn} onPress={onCancel} disabled={sending}>
              <Text style={confirmStyles.cancelText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={confirmStyles.confirmBtn} onPress={onConfirm} disabled={sending}>
              {sending
                ? <ActivityIndicator color="#000" size="small" />
                : <Text style={confirmStyles.confirmText}>Send</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const smsStyles = StyleSheet.create({
  previewBox: {
    backgroundColor: '#080F1A',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#3B82F630',
  },
  previewText: { color: COLORS.white, fontSize: 13, lineHeight: 20 },
});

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
  const [exportLoading, setExportLoading] = useState(false);
  const [pendingPaymentMonth, setPendingPaymentMonth] = useState<string | null>(null);
  const [nextInstallment, setNextInstallment] = useState<any | null>(null);
  const [scheduleAllPaid, setScheduleAllPaid] = useState(false);
  const [lenderName, setLenderName] = useState('');
  const [showSMSConfirm, setShowSMSConfirm] = useState(false);
  const [smsSending, setSmsSending] = useState(false);
  const [showSMSUpgrade, setShowSMSUpgrade] = useState(false);
  const [exportErrorMsg, setExportErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const { isPro } = useFreemium();
  const [overdueInfo, setOverdueInfo] = useState<{
    isOverdue: boolean; isDueSoon: boolean;
    daysOverdue: number; daysToDue: number;
    overdueAmount: number; dueSoonAmount: number;
  } | null>(null);
  const [totalLateFees, setTotalLateFees] = useState(0);
  const [overdueInstallments, setOverdueInstallments] = useState<any[]>([]);

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) { setLoading(false); return; }

      const { data: authData } = await supabase.auth.getUser();
      const u = authData.user;
      const name =
        (typeof u?.user_metadata?.full_name === 'string' && u.user_metadata.full_name) ||
        (typeof u?.user_metadata?.name === 'string' && u.user_metadata.name) ||
        u?.email?.split('@')[0] || 'Lender';
      setLenderName(name);

      const { data: freshLoan, error: loanErr } = await supabase
        .from('loans')
        .select('*')
        .eq('id', loan.id)
        .eq('user_id', user.id)
        .single();
      if (loanErr) console.warn('[LoanDetailScreen] loans fetch:', loanErr.message);
      else if (freshLoan) setLoan(freshLoan);

      const { data: payments, error: paymentsErr } = await supabase
        .from('payments')
        .select('*')
        .eq('loan_id', loan.id)
        .eq('user_id', user.id);
      if (paymentsErr) console.warn('[LoanDetailScreen] payments fetch:', paymentsErr.message);
      setPaidMonths((payments || []).map((p: any) => p.note));

      // Load next due installment from payment_schedule
      const { data: schedData, error: schedErr } = await supabase
        .from('payment_schedule')
        .select('*')
        .eq('loan_id', loan.id)
        .eq('user_id', user.id)
        .order('due_date');
      if (schedErr) console.warn('[LoanDetailScreen] payment_schedule fetch:', schedErr.message);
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
          setOverdueInstallments(overdueRows);
          // Fetch late_fee_type/value separately so we always have the latest
          const { data: lfd } = await supabase
            .from('loans').select('late_fee_type,late_fee_value').eq('id', loan.id).single();
          if (lfd) setTotalLateFees(getTotalLateFees(lfd, overdueRows));
          else setTotalLateFees(0);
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

  const handleExportLoan = async () => {
    setShowMenu(false);
    setExportLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) return;
      const { data: paymentsData, error: pErr } = await supabase
        .from('payments').select('*').eq('loan_id', loan.id).eq('user_id', user.id)
        .order('payment_date', { ascending: true });
      if (pErr) console.warn('[LoanDetailScreen] export payments:', pErr.message);

      const { data: scheduleData, error: sErr } = await supabase
        .from('payment_schedule').select('*').eq('loan_id', loan.id).eq('user_id', user.id)
        .order('due_date', { ascending: true });
      if (sErr) console.warn('[LoanDetailScreen] export schedule:', sErr.message);

      await exportLoanPDF(loan, paymentsData || [], scheduleData || []);
    } catch (e: any) {
      console.error('[LoanDetailScreen] exportLoan error:', e);
      setExportErrorMsg(e?.message ?? 'Could not generate PDF. Please try again.');
    } finally {
      setExportLoading(false);
    }
  };

  const handleWhatsApp = () => {
    const rawPhone = loan.phone?.replace(/\D/g, '') || '';
    if (!rawPhone) return;
    const monthly = calcMonthly(loan);
    const message = `Hi ${loan.borrower_name}, this is a friendly reminder that your monthly interest payment of ${sym}${monthly.toLocaleString()} is due for your loan of ${sym}${loan.principal.toLocaleString()}. Please make the payment at your earliest convenience. Thank you! 🙏`;
    const url = `whatsapp://send?phone=${rawPhone}&text=${encodeURIComponent(message)}`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`);
    });
  };

  const showToast = (msg: string, isError = false) => {
    setToastMsg(msg);
    setToastIsError(isError);
    toastAnim.setValue(0);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.delay(2500),
      Animated.timing(toastAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  const handleSendSMS = async () => {
    setShowSMSConfirm(false);
    setSmsSending(true);
    try {
      const to = normalizePhone(loan.phone || '');
      const result = await sendSMSReminder({
        to,
        borrowerName: loan.borrower_name,
        amount: smsAmount,
        dueDate: smsDueDate,
        lenderName: lenderName || 'Lender',
      });
      showToast(result.success ? 'SMS sent successfully!' : (result.error ?? 'Failed to send SMS'), !result.success);
    } catch {
      showToast('Failed to send SMS', true);
    } finally {
      setSmsSending(false);
    }
  };

  const onPressSMS = () => {
    if (!isPro) { setShowSMSUpgrade(true); return; }
    setShowSMSConfirm(true);
  };

  const monthly = calcMonthly(loan);
  const months = getMonthsBetween(loan.start_date);
  const totalCollected = paidMonths.length * monthly;
  const daysSince = Math.floor((new Date().getTime() - new Date(loan.start_date).getTime()) / (1000 * 60 * 60 * 24));
  const sym = getCurrencySymbol(loan.currency || 'INR');

  const smsAmount = nextInstallment
    ? `${sym}${Number(nextInstallment.expected_amount).toLocaleString()}`
    : `${sym}${monthly.toLocaleString()}`;
  const smsDueDate = nextInstallment
    ? new Date(nextInstallment.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'your next due date';
  const smsPreview = `Hi ${loan.borrower_name}, this is a reminder that ${smsAmount} is due on ${smsDueDate}. Please contact ${lenderName || 'Lender'} for details. - LoanBook`;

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
        title={t('loan_detail.delete_title')}
        message={t('loan_detail.delete_msg', { name: loan.borrower_name })}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        confirmText={t('common.delete')}
        danger
      />
      <ConfirmModal
        visible={showFinishConfirm}
        title={t('loan_detail.finish_title')}
        message={t('loan_detail.finish_msg', { name: loan.borrower_name })}
        onConfirm={handleFinish}
        onCancel={() => setShowFinishConfirm(false)}
        confirmText={t('loan_detail.finish_btn')}
      />
      <ConfirmModal
        visible={!!pendingPaymentMonth}
        title={t('loan_detail.mark_paid_title', { month: pendingPaymentMonth })}
        message={t('loan_detail.mark_paid_msg', { amount: `${sym}${monthly.toLocaleString()}`, month: pendingPaymentMonth })}
        onConfirm={confirmPayment}
        onCancel={() => setPendingPaymentMonth(null)}
        confirmText={t('loan_detail.mark_paid_btn')}
      />

      <ConfirmModal
        visible={!!exportErrorMsg}
        title="Export Failed"
        message={exportErrorMsg ?? ''}
        onConfirm={() => setExportErrorMsg(null)}
        onCancel={() => setExportErrorMsg(null)}
        confirmText="OK"
      />
      <SMSConfirmModal
        visible={showSMSConfirm}
        phone={loan.phone}
        message={smsPreview}
        onConfirm={handleSendSMS}
        onCancel={() => setShowSMSConfirm(false)}
        sending={smsSending}
      />
      <UpgradeModal
        visible={showSMSUpgrade}
        onClose={() => setShowSMSUpgrade(false)}
        onUpgrade={async () => setShowSMSUpgrade(false)}
        reason="feature"
      />
      <Animated.View style={[styles.toast, toastIsError && styles.toastError, { opacity: toastAnim }]} pointerEvents="none">
        <Text style={styles.toastText}>{toastMsg}</Text>
      </Animated.View>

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
            <Text style={styles.menuItemText}>{t('loan_detail.edit')}</Text>
          </TouchableOpacity>
          {loan.status !== 'closed' && (
            <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); setShowFinishConfirm(true); }}>
              <Text style={styles.menuItemText}>{t('loan_detail.mark_finished')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); navigation.navigate('PaymentSchedule', { loanId: loan.id, borrowerName: loan.borrower_name, currency: loan.currency || 'INR' }); }}>
            <Text style={styles.menuItemText}>{t('loan_detail.view_schedule')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuItem} onPress={() => { setShowMenu(false); navigation.navigate('PaymentHistory', { loanId: loan.id, borrowerName: loan.borrower_name }); }}>
            <Text style={styles.menuItemText}>{t('loan_detail.payment_history')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuItem} onPress={handleExportLoan} disabled={exportLoading}>
            <Text style={styles.menuItemText}>{exportLoading ? t('loan_detail.exporting') : t('loan_detail.export_loan')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.menuItem, styles.menuItemDanger]} onPress={() => { setShowMenu(false); setShowDeleteConfirm(true); }}>
            <Text style={[styles.menuItemText, { color: COLORS.red }]}>{t('loan_detail.delete_loan')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* Status Banner */}
        <View style={[styles.statusBanner, loan.status === 'closed' ? styles.statusBannerClosed : styles.statusBannerActive]}>
          <Text style={styles.statusBannerText}>
            {loan.status === 'closed' ? t('loan_detail.loan_closed') : t('loan_detail.active_status', { count: daysSince })}
          </Text>
        </View>

        {/* Main stats */}
        <View style={styles.mainCard}>
          <View style={styles.mainCardRow}>
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>{t('loan_detail.principal')}</Text>
              <Text style={styles.mainStatValue}>{sym}{loan.principal?.toLocaleString()}</Text>
            </View>
            <View style={styles.mainStatDivider} />
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>{t('loan_detail.interest_rate')}</Text>
              <Text style={styles.mainStatValue}>{loan.interest_rate}% / {loan.rate_frequency === 'monthly' ? 'mo' : 'yr'}</Text>
            </View>
            <View style={styles.mainStatDivider} />
            <View style={styles.mainStat}>
              <Text style={styles.mainStatLabel}>{t('loan_detail.per_month')}</Text>
              <Text style={[styles.mainStatValue, { color: COLORS.gold }]}>{sym}{monthly.toLocaleString()}</Text>
            </View>
          </View>
        </View>

        {/* Info row */}
        <View style={styles.infoRow}>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>{t('loan_detail.start_date')}</Text>
            <Text style={styles.infoValue}>{new Date(loan.start_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>{t('loan_detail.type')}</Text>
            <Text style={styles.infoValue}>{loan.interest_type}</Text>
          </View>
          {loan.duration && (
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>{t('loan_detail.duration')}</Text>
              <Text style={styles.infoValue}>{loan.duration}</Text>
            </View>
          )}
        </View>

        {/* Collected summary */}
        <View style={styles.collectedCard}>
          <View>
            <Text style={styles.collectedLabel}>{t('loan_detail.total_collected')}</Text>
            <Text style={styles.collectedValue}>{sym}{totalCollected.toLocaleString()}</Text>
          </View>
          <View style={styles.collectedRight}>
            <Text style={styles.paidCount}>{paidMonths.length} / {months.length}</Text>
            <Text style={styles.paidCountLabel}>{t('loan_detail.months_paid')}</Text>
          </View>
        </View>

        {/* Late fees summary row — only when configured and there are overdue installments */}
        {totalLateFees > 0 && (
          <View style={styles.lateFeeSummaryCard}>
            <View style={styles.lateFeeSummaryLeft}>
              <Text style={styles.lateFeeSummaryIcon}>⏰</Text>
              <View>
                <Text style={styles.lateFeeSummaryLabel}>Late Fees</Text>
                <Text style={styles.lateFeeSummaryHint}>
                  {loan.late_fee_type === 'flat'
                    ? `${sym}${loan.late_fee_value}/day flat`
                    : `${loan.late_fee_value}% of installment/day`}
                </Text>
              </View>
            </View>
            <Text style={styles.lateFeeSummaryAmount}>{sym}{Math.round(totalLateFees).toLocaleString()} accumulated</Text>
          </View>
        )}
        {loan.phone && loan.status !== 'closed' && (
          <TouchableOpacity style={styles.whatsappBtn} onPress={handleWhatsApp}>
            <Text style={styles.whatsappIcon}>💬</Text>
            <Text style={styles.whatsappText}>{t('loan_detail.send_whatsapp')}</Text>
            <Text style={styles.whatsappArrow}>→</Text>
          </TouchableOpacity>
        )}

        {/* SMS Reminder Button */}
        {loan.phone && loan.status !== 'closed' && (
          <TouchableOpacity style={styles.smsBtn} onPress={onPressSMS} disabled={smsSending} activeOpacity={0.8}>
            <Text style={styles.smsIcon}>📱</Text>
            <Text style={styles.smsBtnText}>{smsSending ? 'Sending…' : 'Send SMS Reminder'}</Text>
            {!isPro && <Text style={styles.smsProBadge}>PRO</Text>}
            <Text style={styles.smsArrow}>→</Text>
          </TouchableOpacity>
        )}

        {/* Monthly tracker */}
        {loan.status !== 'closed' && (
          <>
            {overdueInfo?.isOverdue && (
              <View style={styles.alertBannerRed}>
                <Text style={styles.alertBannerRedText}>
                  {t('loan_detail.overdue_banner', { count: overdueInfo.daysOverdue, amount: `${sym}${overdueInfo.overdueAmount.toLocaleString()}` })}
                  {totalLateFees > 0 ? ` + ${sym}${Math.round(totalLateFees).toLocaleString()} late fees` : ''}
                </Text>
              </View>
            )}
            {overdueInfo?.isDueSoon && (
              <View style={styles.alertBannerYellow}>
                <Text style={styles.alertBannerYellowText}>
                  {t('loan_detail.due_soon_banner', { count: overdueInfo.daysToDue, amount: `${sym}${overdueInfo.dueSoonAmount.toLocaleString()}` })}
                </Text>
              </View>
            )}
            <Text style={styles.sectionTitle}>{t('loan_detail.monthly_tracker')}</Text>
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
                        <Text style={styles.paidLabel}>{t('common.paid')}</Text>
                      )}
                      {status === 'current' && (
                        <Text style={styles.currentAmount}>{sym}{monthly.toLocaleString()}</Text>
                      )}
                      {status === 'overdue' && (
                        <Text style={styles.overdueLabel}>{t('common.overdue')}</Text>
                      )}
                      {status === 'future' && (
                        <Text style={styles.futureAmount}>{sym}{monthly.toLocaleString()}</Text>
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
                  <Text style={styles.nextDueLabel}>{t('loan_detail.next_due')}</Text>
                  <Text style={styles.nextDueDate}>
                    {new Date(nextInstallment.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.nextDueAmount}>{sym}{Number(nextInstallment.expected_amount).toLocaleString()}</Text>
                  {nextInstallment.status === 'overdue' && (
                    <View style={styles.overdueBadge}>
                      <Text style={styles.overdueBadgeText}>{t('loan_detail.overdue_badge')}</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : scheduleAllPaid ? (
              <View style={styles.allPaidPill}>
                <Text style={styles.allPaidText}>{t('loan_detail.all_paid')}</Text>
              </View>
            ) : null}
          </>
        )}

        {loan.notes ? (
          <View style={styles.notesCard}>
            <Text style={styles.notesLabel}>{t('loan_detail.notes')}</Text>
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
  container: { flex: 1, paddingHorizontal: 16, backgroundColor: '#000000' },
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
  whatsappBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0A2A1A', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#25D36640', gap: 12 },
  whatsappIcon: { fontSize: 24 },
  whatsappText: { flex: 1, color: '#25D366', fontWeight: '700', fontSize: 15 },
  whatsappArrow: { color: '#25D366', fontSize: 18, fontWeight: '700' },
  smsBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#080F1A', borderRadius: 14, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: '#3B82F640', gap: 12 },
  smsIcon: { fontSize: 24 },
  smsBtnText: { flex: 1, color: '#60A5FA', fontWeight: '700', fontSize: 15 },
  smsProBadge: { color: COLORS.gold, fontSize: 10, fontWeight: '800', backgroundColor: '#1A1200', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  smsArrow: { color: '#60A5FA', fontSize: 18, fontWeight: '700' },
  toast: { position: 'absolute', bottom: 32, left: 24, right: 24, backgroundColor: '#041A08', borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: COLORS.green + '50', zIndex: 300 },
  toastError: { backgroundColor: '#1A0408', borderColor: COLORS.red + '50' },
  toastText: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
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

  // Late fees summary card
  lateFeeSummaryCard: {
    backgroundColor: '#1C0000', borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.red + '40',
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 12, gap: 12,
  },
  lateFeeSummaryLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  lateFeeSummaryIcon: { fontSize: 20 },
  lateFeeSummaryLabel: { color: COLORS.red, fontSize: 13, fontWeight: '700' },
  lateFeeSummaryHint: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  lateFeeSummaryAmount: { color: COLORS.red, fontSize: 13, fontWeight: '800', textAlign: 'right', flexShrink: 0 },
});
