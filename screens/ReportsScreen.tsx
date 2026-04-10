import React, { useState, useCallback } from 'react';
import { StyleSheet, Text, View, ScrollView, SafeAreaView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function BarChart({ data, maxValue }: { data: { label: string; value: number; color: string }[]; maxValue: number }) {
  return (
    <View style={chart.container}>
      {data.map((item, i) => {
        const barHeight = Math.max(maxValue > 0 ? (item.value / maxValue) * 120 : 0, item.value > 0 ? 4 : 0);
        return (
          <View key={i} style={chart.barWrapper}>
            <Text style={chart.barValue}>
              {item.value > 0 ? `₹${item.value >= 1000 ? (item.value / 1000).toFixed(1) + 'k' : item.value}` : ''}
            </Text>
            <View style={chart.barTrack}>
              <View style={[chart.bar, { height: barHeight, backgroundColor: item.color }]} />
            </View>
            <Text style={chart.barLabel}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const chart = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 8, height: 160 },
  barWrapper: { flex: 1, alignItems: 'center', gap: 4 },
  barValue: { color: COLORS.muted, fontSize: 9, textAlign: 'center' },
  barTrack: { width: '60%', height: 120, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  barLabel: { color: COLORS.muted, fontSize: 9, textAlign: 'center', marginTop: 4 },
});

export default function ReportsScreen() {
  const [loans, setLoans] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'monthly' | 'loans'>('overview');

  useFocusEffect(useCallback(() => {
    const load = async () => {
      setLoading(true);
      try {
        const user = await getCurrentUser();
        if (!user) { setLoading(false); return; }

        const { data: loanData } = await supabase
          .from('loans')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        const { data: payData } = await supabase
          .from('payments')
          .select('*')
          .eq('user_id', user.id)
          .order('payment_date', { ascending: false });

        setLoans(loanData || []);
        setPayments(payData || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []));

  const activeLoans = loans.filter(l => l.status === 'active');
  const closedLoans = loans.filter(l => l.status === 'closed');
  const totalLent = activeLoans.reduce((s, l) => s + l.principal, 0);
  const totalMonthlyInterest = activeLoans.reduce((s, l) => s + calcMonthly(l), 0);
  const totalCollected = payments.reduce((s, p) => s + p.amount, 0);

  const getLast6Months = () => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const label = d.toLocaleDateString('en-GB', { month: 'short' });
      const key = d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
      const collected = payments.filter(p => p.note === key).reduce((s, p) => s + p.amount, 0);
      months.push({ label, value: collected, color: collected > 0 ? COLORS.gold : COLORS.cardBorder });
    }
    return months;
  };

  const monthlyData = getLast6Months();
  const maxMonthly = Math.max(...monthlyData.map(m => m.value), 1);

  const byRate = activeLoans.reduce((acc: any, l) => {
    const band = l.interest_rate <= 1 ? '0-1%' : l.interest_rate <= 2 ? '1-2%' : l.interest_rate <= 5 ? '2-5%' : '5%+';
    acc[band] = (acc[band] || 0) + 1;
    return acc;
  }, {});

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator color={COLORS.gold} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reports</Text>
        <Text style={styles.headerSub}>Your lending overview</Text>
      </View>

      <View style={styles.tabs}>
        {(['overview', 'monthly', 'loans'] as const).map(tab => (
          <TouchableOpacity key={tab} style={[styles.tab, activeTab === tab && styles.tabActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {activeTab === 'overview' && (
          <View>
            <View style={styles.bigCard}>
              <Text style={styles.bigCardLabel}>TOTAL MONEY LENT OUT</Text>
              <Text style={styles.bigCardValue}>₹{totalLent.toLocaleString()}</Text>
              <View style={styles.bigCardRow}>
                <View style={styles.bigCardStat}>
                  <Text style={styles.bigCardStatValue}>{activeLoans.length}</Text>
                  <Text style={styles.bigCardStatLabel}>Active</Text>
                </View>
                <View style={styles.bigCardDivider} />
                <View style={styles.bigCardStat}>
                  <Text style={styles.bigCardStatValue}>{closedLoans.length}</Text>
                  <Text style={styles.bigCardStatLabel}>Closed</Text>
                </View>
                <View style={styles.bigCardDivider} />
                <View style={styles.bigCardStat}>
                  <Text style={styles.bigCardStatValue}>{loans.length}</Text>
                  <Text style={styles.bigCardStatLabel}>Total</Text>
                </View>
              </View>
            </View>

            <View style={styles.row}>
              <View style={[styles.statCard, styles.statCardGold]}>
                <Text style={styles.statCardIcon}>💰</Text>
                <Text style={styles.statCardLabel}>Monthly Interest Due</Text>
                <Text style={styles.statCardValue}>₹{totalMonthlyInterest.toLocaleString()}</Text>
              </View>
              <View style={[styles.statCard, styles.statCardGreen]}>
                <Text style={styles.statCardIcon}>✅</Text>
                <Text style={styles.statCardLabel}>Total Collected</Text>
                <Text style={[styles.statCardValue, { color: COLORS.green }]}>₹{totalCollected.toLocaleString()}</Text>
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.statCard}>
                <Text style={styles.statCardIcon}>📈</Text>
                <Text style={styles.statCardLabel}>Collection Rate</Text>
                <Text style={styles.statCardValue}>
                  {totalMonthlyInterest > 0 ? Math.min(Math.round((totalCollected / (totalMonthlyInterest * 3)) * 100), 100) + '%' : '0%'}
                </Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statCardIcon}>📊</Text>
                <Text style={styles.statCardLabel}>Avg Loan Size</Text>
                <Text style={styles.statCardValue}>
                  {activeLoans.length > 0 ? `₹${Math.round(totalLent / activeLoans.length).toLocaleString()}` : '₹0'}
                </Text>
              </View>
            </View>

            {Object.keys(byRate).length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Loans by Interest Rate</Text>
                {Object.entries(byRate).map(([band, count]: any) => (
                  <View key={band} style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>{band}</Text>
                    <View style={styles.breakdownBarTrack}>
                      <View style={[styles.breakdownBar, { width: `${(count / activeLoans.length) * 100}%` }]} />
                    </View>
                    <Text style={styles.breakdownCount}>{count} loan{count > 1 ? 's' : ''}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {activeTab === 'monthly' && (
          <View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Interest Collected — Last 6 Months</Text>
              <Text style={styles.sectionSub}>Based on payments marked as paid</Text>
              <View style={styles.chartCard}>
                <BarChart data={monthlyData} maxValue={maxMonthly} />
              </View>
            </View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Monthly Breakdown</Text>
              {monthlyData.map((m, i) => (
                <View key={i} style={styles.monthRow}>
                  <Text style={styles.monthLabel}>{m.label}</Text>
                  <Text style={[styles.monthValue, m.value > 0 ? { color: COLORS.green } : { color: COLORS.muted }]}>
                    {m.value > 0 ? `₹${m.value.toLocaleString()}` : 'Nothing collected'}
                  </Text>
                </View>
              ))}
            </View>
            <View style={[styles.statCard, { marginHorizontal: 0 }]}>
              <Text style={styles.statCardLabel}>Expected Monthly (all active loans)</Text>
              <Text style={[styles.statCardValue, { color: COLORS.gold, fontSize: 28 }]}>₹{totalMonthlyInterest.toLocaleString()}</Text>
            </View>
          </View>
        )}

        {activeTab === 'loans' && (
          <View>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>All Loans</Text>
              {loans.length === 0 ? (
                <Text style={styles.emptyText}>No loans yet</Text>
              ) : (
                loans.map((loan, i) => {
                  const monthly = calcMonthly(loan);
                  const loanPayments = payments.filter(p => p.loan_id === loan.id);
                  const collected = loanPayments.reduce((s, p) => s + p.amount, 0);
                  return (
                    <View key={i} style={styles.loanRow}>
                      <View style={styles.loanRowLeft}>
                        <View style={styles.loanRowAvatar}>
                          <Text style={styles.loanRowAvatarText}>
                            {loan.borrower_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.loanRowName}>{loan.borrower_name}</Text>
                          <Text style={styles.loanRowMeta}>₹{loan.principal.toLocaleString()} • {loan.interest_rate}%</Text>
                        </View>
                      </View>
                      <View style={styles.loanRowRight}>
                        <Text style={[styles.loanRowStatus, loan.status === 'closed' ? { color: COLORS.muted } : { color: COLORS.green }]}>
                          {loan.status?.toUpperCase()}
                        </Text>
                        <Text style={styles.loanRowCollected}>₹{collected.toLocaleString()} collected</Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  headerTitle: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  headerSub: { color: COLORS.muted, fontSize: 13, marginTop: 2 },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  tabActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  tabText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#000' },
  container: { flex: 1, paddingHorizontal: 16 },
  bigCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 20, marginBottom: 12, borderWidth: 1, borderColor: COLORS.cardBorder },
  bigCardLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, marginBottom: 8 },
  bigCardValue: { color: COLORS.white, fontSize: 36, fontWeight: '800', marginBottom: 16 },
  bigCardRow: { flexDirection: 'row', alignItems: 'center' },
  bigCardStat: { flex: 1, alignItems: 'center' },
  bigCardStatValue: { color: COLORS.white, fontSize: 20, fontWeight: '700' },
  bigCardStatLabel: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  bigCardDivider: { width: 1, height: 32, backgroundColor: COLORS.cardBorder },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.cardBorder },
  statCardGold: { borderColor: COLORS.gold + '40' },
  statCardGreen: { borderColor: COLORS.green + '40' },
  statCardIcon: { fontSize: 24, marginBottom: 8 },
  statCardLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', marginBottom: 6 },
  statCardValue: { color: COLORS.white, fontSize: 20, fontWeight: '800' },
  section: { marginBottom: 20 },
  sectionTitle: { color: COLORS.white, fontSize: 15, fontWeight: '700', marginBottom: 6 },
  sectionSub: { color: COLORS.muted, fontSize: 12, marginBottom: 14 },
  chartCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.cardBorder },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  breakdownLabel: { color: COLORS.white, fontSize: 13, width: 40 },
  breakdownBarTrack: { flex: 1, height: 8, backgroundColor: COLORS.cardBorder, borderRadius: 4, overflow: 'hidden' },
  breakdownBar: { height: '100%', backgroundColor: COLORS.gold, borderRadius: 4 },
  breakdownCount: { color: COLORS.muted, fontSize: 12, width: 60, textAlign: 'right' },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  monthLabel: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
  monthValue: { fontSize: 14, fontWeight: '700' },
  emptyText: { color: COLORS.muted, fontSize: 14, textAlign: 'center', marginTop: 20 },
  loanRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: COLORS.cardBorder },
  loanRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  loanRowAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  loanRowAvatarText: { color: COLORS.gold, fontWeight: '700', fontSize: 13 },
  loanRowName: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
  loanRowMeta: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  loanRowRight: { alignItems: 'flex-end', gap: 4 },
  loanRowStatus: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  loanRowCollected: { color: COLORS.muted, fontSize: 11 },
});