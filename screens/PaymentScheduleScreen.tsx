import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, FlatList,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { syncScheduleStatus } from '../utils/scheduleUtils';
import { getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';
import { calculateLateFee } from '../utils/lateFeeUtils';
import type { AppStackNav, AppStackRoute } from '../types/navigation';

type Props = {
  navigation: AppStackNav<'PaymentSchedule'>;
  route: AppStackRoute<'PaymentSchedule'>;
};

type InstallmentStatus = 'paid' | 'partial' | 'overdue' | 'pending';

const STATUS_COLOR: Record<InstallmentStatus, string> = {
  paid:    COLORS.green,
  partial: COLORS.yellow,
  overdue: COLORS.red,
  pending: COLORS.muted,
};

function getStatusLabel(status: InstallmentStatus): string {
  if (status === 'paid')    return t('payment_schedule.paid_label');
  if (status === 'partial') return t('payment_schedule.partial_label');
  if (status === 'overdue') return t('payment_schedule.overdue_label');
  return t('payment_schedule.pending_label');
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

export default function PaymentScheduleScreen({ navigation, route }: Props) {
  const { loanId, borrowerName, currency = 'INR' } = route.params;
  const sym = getCurrencySymbol(currency);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loanMeta, setLoanMeta] = useState<{ late_fee_type: string; late_fee_value: number } | null>(null);

  useFocusEffect(useCallback(() => {
    loadSchedule();
  }, []));

  const loadSchedule = async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) { setLoading(false); return; }

      const [{ data: schedData }, { data: paymentsData }, { data: loanData }] = await Promise.all([
        supabase
          .from('payment_schedule')
          .select('*')
          .eq('loan_id', loanId)
          .eq('user_id', user.id)
          .order('installment_number'),
        supabase
          .from('payments')
          .select('*')
          .eq('loan_id', loanId)
          .eq('user_id', user.id),
        supabase
          .from('loans')
          .select('late_fee_type,late_fee_value')
          .eq('id', loanId)
          .eq('user_id', user.id)
          .single(),
      ]);

      if (loanData) setLoanMeta(loanData);

      const sched = schedData || [];
      const payments = paymentsData || [];

      if (sched.length > 0) {
        await syncScheduleStatus(loanId, payments, sched);
        const { data: fresh } = await supabase
          .from('payment_schedule')
          .select('*')
          .eq('loan_id', loanId)
          .eq('user_id', user.id)
          .order('installment_number');
        setSchedule(fresh || []);
      } else {
        setSchedule([]);
      }
    } catch (e) {
      console.error('[PaymentScheduleScreen]', e);
    } finally {
      setLoading(false);
    }
  };

  const paid      = schedule.filter(i => i.status === 'paid').length;
  const overdue   = schedule.filter(i => i.status === 'overdue').length;
  const remaining = schedule.filter(i => i.status === 'pending' || i.status === 'partial').length;

  const renderItem = ({ item }: { item: any }) => {
    const status = (item.status || 'pending') as InstallmentStatus;
    const isOverdue = status === 'overdue';
    const color = STATUS_COLOR[status] ?? COLORS.muted;
    const showBreakdown = item.principal_component > 0 && item.interest_component > 0;
    const lateFee = isOverdue && loanMeta ? calculateLateFee(loanMeta, item) : 0;

    return (
      <View style={[styles.card, isOverdue && styles.cardOverdue]}>
        {isOverdue && <View style={styles.overdueAccent} />}
        <View style={styles.cardContent}>
          <View style={styles.cardLeft}>
            <Text style={styles.installmentNum}>#{item.installment_number}</Text>
            <Text style={styles.dueDate}>{formatDate(item.due_date)}</Text>
            {showBreakdown && (
              <Text style={styles.breakdown}>
                P: {sym}{Number(item.principal_component).toLocaleString()}{'  '}
                I: {sym}{Number(item.interest_component).toLocaleString()}
              </Text>
            )}
            {lateFee > 0 && (
              <Text style={styles.lateFeeText}>
                Late fee: {sym}{Math.round(lateFee).toLocaleString()}
              </Text>
            )}
          </View>
          <View style={styles.cardRight}>
            <Text style={styles.amount}>{sym}{Number(item.expected_amount).toLocaleString()}</Text>
            <View style={[styles.badge, { backgroundColor: color + '22', borderColor: color + '66' }]}>
              <Text style={[styles.badgeText, { color }]}>
                {getStatusLabel(status)}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{t('payment_schedule.title')}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{borrowerName}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.gold} size="large" />
        </View>
      ) : schedule.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyIcon}>📅</Text>
          <Text style={styles.emptyText}>{t('payment_schedule.no_schedule')}</Text>
          <Text style={styles.emptyHint}>{t('payment_schedule.no_schedule_hint')}</Text>
        </View>
      ) : (
        <>
          {/* Summary strip */}
          <View style={styles.summaryRow}>
            <View style={[styles.summaryBox, styles.summaryBorder]}>
              <Text style={styles.summaryNum}>{schedule.length}</Text>
              <Text style={styles.summaryLabel}>{t('payment_schedule.total')}</Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBorder]}>
              <Text style={[styles.summaryNum, { color: COLORS.green }]}>{paid}</Text>
              <Text style={styles.summaryLabel}>{t('payment_schedule.paid')}</Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBorder]}>
              <Text style={[styles.summaryNum, { color: COLORS.red }]}>{overdue}</Text>
              <Text style={styles.summaryLabel}>{t('payment_schedule.overdue')}</Text>
            </View>
            <View style={styles.summaryBox}>
              <Text style={[styles.summaryNum, { color: COLORS.gold }]}>{remaining}</Text>
              <Text style={styles.summaryLabel}>{t('payment_schedule.remaining')}</Text>
            </View>
          </View>

          <FlatList
            data={schedule}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardBorder,
    gap: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: COLORS.card,
    alignItems: 'center', justifyContent: 'center',
  },
  backArrow: { color: COLORS.white, fontSize: 18 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  headerSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { color: COLORS.white, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  emptyHint: { color: COLORS.muted, fontSize: 13, textAlign: 'center', lineHeight: 20 },

  summaryRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardBorder,
  },
  summaryBox: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  summaryBorder: { borderRightWidth: 1, borderRightColor: COLORS.cardBorder },
  summaryNum: { color: COLORS.white, fontSize: 20, fontWeight: '800' },
  summaryLabel: { color: COLORS.muted, fontSize: 11, marginTop: 3 },

  list: { padding: 16, paddingBottom: 40 },

  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    overflow: 'hidden',
    flexDirection: 'row',
    marginBottom: 10,
  },
  cardOverdue: { borderColor: COLORS.red + '60' },
  overdueAccent: { width: 3, backgroundColor: COLORS.red },
  cardContent: {
    flex: 1,
    flexDirection: 'row',
    padding: 14,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLeft: { flex: 1, gap: 3 },
  cardRight: { alignItems: 'flex-end', gap: 6, marginLeft: 12 },

  installmentNum: { color: COLORS.muted, fontSize: 11, fontWeight: '600' },
  dueDate: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
  breakdown: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  lateFeeText: { color: COLORS.red, fontSize: 11, fontWeight: '600', marginTop: 3 },

  amount: { color: COLORS.gold, fontSize: 16, fontWeight: '800' },
  badge: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
