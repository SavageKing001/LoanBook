import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  ActivityIndicator, Modal, TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';

interface Payment {
  id: string;
  amount: number;
  payment_date: string;
  note: string;
  created_at: string;
}

export default function PaymentHistoryScreen({ route, navigation }: any) {
  const { loanId, borrowerName } = route.params;
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loan, setLoan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [newAmount, setNewAmount] = useState('');
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const loadData = async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) { setLoading(false); return; }
      const [{ data: loanData }, { data: payData }] = await Promise.all([
        supabase.from('loans').select('*').eq('id', loanId).eq('user_id', user.id).single(),
        supabase.from('payments').select('*').eq('loan_id', loanId).eq('user_id', user.id).order('payment_date', { ascending: false }),
      ]);
      setLoan(loanData);
      setPayments(payData || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleAddPayment = async () => {
    if (!newAmount || isNaN(Number(newAmount))) return;
    setSaving(true);
    try {
      const user = await getCurrentUser();
      if (!user) return;
      const { error } = await supabase.from('payments').insert([{
        loan_id: loanId,
        amount: Number(newAmount),
        payment_date: new Date().toISOString().split('T')[0],
        note: newNote.trim() || 'Manual payment',
        user_id: user.id,
      }]);
      if (error) throw error;
      setNewAmount('');
      setNewNote('');
      setShowAddPayment(false);
      loadData();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    try {
      const user = await getCurrentUser();
      if (!user) return;
      const { error } = await supabase
        .from('payments')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (error) throw error;
      setPayments(prev => prev.filter(p => p.id !== id));
    } catch (e) {
      console.error(e);
    } finally {
      setShowDeleteConfirm(null);
    }
  };

  const totalCollected = payments.reduce((s, p) => s + p.amount, 0);
  const monthlyInterest = loan ? (loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate) * loan.principal / 100 : 0;
  const outstanding = loan ? Math.max(loan.principal - totalCollected, 0) : 0;
  const sym = getCurrencySymbol(loan?.currency || 'INR');

  return (
    <SafeAreaView style={styles.safe}>

      {/* Add Payment Modal */}
      <Modal visible={showAddPayment} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowAddPayment(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{t('payment_history.record_payment')}</Text>
            <Text style={styles.modalSub}>{t('payment_history.from', { name: borrowerName })}</Text>

            <Text style={styles.fieldLabel}>{t('payment_history.amount_label', { symbol: sym })}</Text>
            <TextInput
              style={styles.input}
              placeholder={`e.g. ${monthlyInterest.toLocaleString()}`}
              placeholderTextColor={COLORS.muted}
              value={newAmount}
              onChangeText={setNewAmount}
              keyboardType="numeric"
              autoFocus
            />

            <Text style={styles.fieldLabel}>{t('payment_history.note_label')}</Text>
            <TextInput
              style={styles.input}
              placeholder={t('payment_history.note_placeholder')}
              placeholderTextColor={COLORS.muted}
              value={newNote}
              onChangeText={setNewNote}
            />

            {/* Quick amount shortcuts */}
            {monthlyInterest > 0 && (
              <View style={styles.shortcuts}>
                <Text style={styles.shortcutLabel}>{t('payment_history.quick_amounts')}</Text>
                <View style={styles.shortcutRow}>
                  {[monthlyInterest, monthlyInterest * 3, loan?.principal].filter(Boolean).map((amt, i) => (
                    <TouchableOpacity
                      key={i}
                      style={styles.shortcutBtn}
                      onPress={() => setNewAmount(String(amt))}
                    >
                      <Text style={styles.shortcutBtnText}>{sym}{amt?.toLocaleString()}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <TouchableOpacity style={styles.saveBtn} onPress={handleAddPayment} disabled={saving}>
              {saving ? <ActivityIndicator color="#000" /> : <Text style={styles.saveBtnText}>{t('payment_history.save')}</Text>}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal visible={!!showDeleteConfirm} transparent animationType="fade">
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>{t('payment_history.delete_title')}</Text>
            <Text style={styles.confirmMsg}>{t('payment_history.delete_msg')}</Text>
            <View style={styles.confirmBtns}>
              <TouchableOpacity style={styles.confirmCancel} onPress={() => setShowDeleteConfirm(null)}>
                <Text style={styles.confirmCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmDelete} onPress={() => handleDeletePayment(showDeleteConfirm!)}>
                <Text style={styles.confirmDeleteText}>{t('common.delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{t('payment_history.title')}</Text>
          <Text style={styles.headerSub}>{borrowerName}</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddPayment(true)}>
          <Text style={styles.addBtnText}>{t('payment_history.add')}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.gold} size="large" /></View>
      ) : (
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

          {/* Summary */}
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('payment_history.collected')}</Text>
              <Text style={[styles.summaryValue, { color: COLORS.green }]}>{sym}{totalCollected.toLocaleString()}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('payment_history.principal')}</Text>
              <Text style={styles.summaryValue}>{sym}{loan?.principal?.toLocaleString() || 0}</Text>
            </View>
            <View style={[styles.summaryCard, { borderColor: COLORS.red + '40' }]}>
              <Text style={styles.summaryLabel}>{t('payment_history.outstanding')}</Text>
              <Text style={[styles.summaryValue, { color: outstanding > 0 ? COLORS.red : COLORS.green }]}>
                {sym}{outstanding.toLocaleString()}
              </Text>
            </View>
          </View>

          {/* Monthly interest reminder */}
          {monthlyInterest > 0 && loan?.status !== 'closed' && (
            <View style={styles.reminderCard}>
              <Text style={styles.reminderText}>{t('payment_history.monthly_due')}</Text>
              <Text style={styles.reminderAmount}>{sym}{monthlyInterest.toLocaleString()}</Text>
            </View>
          )}

          {/* Timeline */}
          <Text style={styles.sectionTitle}>
            {payments.length === 0 ? t('payment_history.no_payments') : t('payment_history.count', { count: payments.length })}
          </Text>

          {payments.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📭</Text>
              <Text style={styles.emptyText}>{t('payment_history.no_payments_recorded')}</Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={() => setShowAddPayment(true)}>
                <Text style={styles.emptyBtnText}>{t('payment_history.record_first')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.timeline}>
              {payments.map((payment, i) => (
                <View key={payment.id} style={styles.timelineItem}>
                  <View style={styles.timelineLine}>
                    <View style={styles.timelineDot} />
                    {i < payments.length - 1 && <View style={styles.timelineConnector} />}
                  </View>
                  <View style={styles.timelineContent}>
                    <View style={styles.paymentCard}>
                      <View style={styles.paymentCardTop}>
                        <View>
                          <Text style={styles.paymentAmount}>{sym}{payment.amount.toLocaleString()}</Text>
                          <Text style={styles.paymentNote}>{payment.note || 'Payment'}</Text>
                        </View>
                        <View style={styles.paymentRight}>
                          <Text style={styles.paymentDate}>
                            {new Date(payment.payment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </Text>
                          <TouchableOpacity
                            style={styles.deletePaymentBtn}
                            onPress={() => setShowDeleteConfirm(payment.id)}
                          >
                            <Text style={styles.deletePaymentIcon}>🗑️</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder, gap: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  backArrow: { color: COLORS.white, fontSize: 18 },
  headerInfo: { flex: 1 },
  headerTitle: { color: COLORS.white, fontSize: 17, fontWeight: '700' },
  headerSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  addBtnText: { color: '#000', fontWeight: '800', fontSize: 13 },
  container: { flex: 1, paddingHorizontal: 16 },
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 12 },
  summaryCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  summaryLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 4 },
  summaryValue: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  reminderCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1200', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: COLORS.gold + '40' },
  reminderText: { color: COLORS.muted, fontSize: 13 },
  reminderAmount: { color: COLORS.gold, fontSize: 15, fontWeight: '800' },
  sectionTitle: { color: COLORS.white, fontSize: 15, fontWeight: '700', marginBottom: 14 },
  emptyState: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  emptyIcon: { fontSize: 48 },
  emptyText: { color: COLORS.muted, fontSize: 14 },
  emptyBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  emptyBtnText: { color: '#000', fontWeight: '800' },
  timeline: { gap: 0 },
  timelineItem: { flexDirection: 'row', gap: 12 },
  timelineLine: { alignItems: 'center', width: 20 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.gold, marginTop: 16 },
  timelineConnector: { width: 2, flex: 1, backgroundColor: COLORS.cardBorder, marginTop: 4, marginBottom: 4 },
  timelineContent: { flex: 1, paddingBottom: 12 },
  paymentCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.cardBorder },
  paymentCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  paymentAmount: { color: COLORS.green, fontSize: 18, fontWeight: '800' },
  paymentNote: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  paymentRight: { alignItems: 'flex-end', gap: 8 },
  paymentDate: { color: COLORS.muted, fontSize: 12 },
  deletePaymentBtn: { padding: 4 },
  deletePaymentIcon: { fontSize: 14 },
  // Modal styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, borderWidth: 1, borderColor: COLORS.cardBorder },
  modalTitle: { color: COLORS.white, fontSize: 20, fontWeight: '800', marginBottom: 4 },
  modalSub: { color: COLORS.muted, fontSize: 13, marginBottom: 20 },
  fieldLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', marginBottom: 8 },
  input: { backgroundColor: '#0D0D0D', borderRadius: 12, padding: 14, color: COLORS.white, fontSize: 15, borderWidth: 1, borderColor: COLORS.cardBorder, marginBottom: 16 },
  shortcuts: { marginBottom: 20 },
  shortcutLabel: { color: COLORS.muted, fontSize: 11, marginBottom: 8 },
  shortcutRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  shortcutBtn: { backgroundColor: '#1A1200', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.gold + '40' },
  shortcutBtnText: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  saveBtnText: { color: '#000', fontWeight: '800', fontSize: 15 },
  // Confirm modal
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  confirmBox: { backgroundColor: COLORS.card, borderRadius: 20, padding: 24, width: '100%', borderWidth: 1, borderColor: COLORS.cardBorder },
  confirmTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  confirmMsg: { color: COLORS.muted, fontSize: 14, lineHeight: 22, marginBottom: 24 },
  confirmBtns: { flexDirection: 'row', gap: 12 },
  confirmCancel: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#1A1A1A', alignItems: 'center' },
  confirmCancelText: { color: COLORS.white, fontWeight: '600' },
  confirmDelete: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.redBg, borderWidth: 1, borderColor: COLORS.red, alignItems: 'center' },
  confirmDeleteText: { color: COLORS.red, fontWeight: '800' },
});