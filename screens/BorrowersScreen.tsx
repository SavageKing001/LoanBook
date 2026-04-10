import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  SafeAreaView, TextInput, ActivityIndicator
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function initials(name: string) {
  return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

interface BorrowerSummary {
  name: string;
  phone: string;
  activeLoans: number;
  closedLoans: number;
  totalPrincipal: number;
  totalMonthly: number;
  totalCollected: number;
  loans: any[];
}

export default function BorrowersScreen({ navigation }: any) {
  const [borrowers, setBorrowers] = useState<BorrowerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useFocusEffect(useCallback(() => {
    const load = async () => {
      setLoading(true);
      try {
        const user = await getCurrentUser();
        if (!user) { setLoading(false); return; }

        // Load only this user's loans
        const { data: loans } = await supabase
          .from('loans')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        // Load only this user's payments
        const { data: payments } = await supabase
          .from('payments')
          .select('*')
          .eq('user_id', user.id);

        const loanList = loans || [];
        const paymentList = payments || [];

        // Group loans by borrower name
        const map: Record<string, BorrowerSummary> = {};
        for (const loan of loanList) {
          const key = loan.borrower_name.trim().toLowerCase();
          if (!map[key]) {
            map[key] = {
              name: loan.borrower_name,
              phone: loan.phone || '',
              activeLoans: 0,
              closedLoans: 0,
              totalPrincipal: 0,
              totalMonthly: 0,
              totalCollected: 0,
              loans: [],
            };
          }
          map[key].loans.push(loan);
          if (loan.status === 'closed') {
            map[key].closedLoans += 1;
          } else {
            map[key].activeLoans += 1;
            map[key].totalPrincipal += loan.principal;
            map[key].totalMonthly += calcMonthly(loan);
          }
          // Sum collected payments for this loan
          const loanPayments = paymentList.filter((p: any) => p.loan_id === loan.id);
          map[key].totalCollected += loanPayments.reduce((s: number, p: any) => s + p.amount, 0);
        }

        setBorrowers(Object.values(map).sort((a, b) => b.activeLoans - a.activeLoans));
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []));

  const filtered = borrowers.filter(b => {
    const q = search.trim().toLowerCase();
    return !q || b.name.toLowerCase().includes(q) || b.phone.includes(q);
  });

  const totalBorrowers = borrowers.length;
  const totalActive = borrowers.reduce((s, b) => s + b.activeLoans, 0);
  const totalLent = borrowers.reduce((s, b) => s + b.totalPrincipal, 0);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Borrowers</Text>
        <Text style={styles.headerSub}>{totalBorrowers} people</Text>
      </View>

      {/* Summary cards */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{totalBorrowers}</Text>
          <Text style={styles.summaryLabel}>Total</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: COLORS.green }]}>{totalActive}</Text>
          <Text style={styles.summaryLabel}>Active Loans</Text>
        </View>
        <View style={[styles.summaryCard, { borderColor: COLORS.gold + '40' }]}>
          <Text style={[styles.summaryValue, { color: COLORS.gold }]}>₹{totalLent.toLocaleString()}</Text>
          <Text style={styles.summaryLabel}>Total Lent</Text>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search borrowers..."
          placeholderTextColor={COLORS.muted}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={styles.searchClear}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.gold} size="large" /></View>
      ) : (
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>{search ? '🔍' : '👥'}</Text>
              <Text style={styles.emptyTitle}>{search ? `No results for "${search}"` : 'No borrowers yet'}</Text>
              <Text style={styles.emptyDesc}>
                {search ? 'Try a different name or phone' : 'Borrowers appear here once you add loans'}
              </Text>
            </View>
          ) : (
            filtered.map((b, i) => (
              <View key={i} style={styles.borrowerCard}>
                {/* Top row */}
                <View style={styles.borrowerTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials(b.name)}</Text>
                  </View>
                  <View style={styles.borrowerInfo}>
                    <Text style={styles.borrowerName}>{b.name}</Text>
                    {b.phone ? <Text style={styles.borrowerPhone}>{b.phone}</Text> : null}
                  </View>
                  <View style={styles.badgeCol}>
                    {b.activeLoans > 0 && (
                      <View style={styles.activeBadge}>
                        <Text style={styles.activeBadgeText}>{b.activeLoans} Active</Text>
                      </View>
                    )}
                    {b.closedLoans > 0 && (
                      <View style={styles.closedBadge}>
                        <Text style={styles.closedBadgeText}>{b.closedLoans} Closed</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Stats row */}
                {b.activeLoans > 0 && (
                  <View style={styles.statsRow}>
                    <View style={styles.stat}>
                      <Text style={styles.statLabel}>Principal</Text>
                      <Text style={styles.statValue}>₹{b.totalPrincipal.toLocaleString()}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.stat}>
                      <Text style={styles.statLabel}>Per Month</Text>
                      <Text style={[styles.statValue, { color: COLORS.gold }]}>₹{b.totalMonthly.toLocaleString()}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.stat}>
                      <Text style={styles.statLabel}>Collected</Text>
                      <Text style={[styles.statValue, { color: COLORS.green }]}>₹{b.totalCollected.toLocaleString()}</Text>
                    </View>
                  </View>
                )}

                {/* Loans list */}
                <View style={styles.loansPreview}>
                  {b.loans.slice(0, 3).map((loan, j) => (
                    <TouchableOpacity
                      key={j}
                      style={styles.loanChip}
                      onPress={() => navigation.navigate('LoanDetail', { loan })}
                    >
                      <View style={[styles.loanChipDot, { backgroundColor: loan.status === 'closed' ? COLORS.muted : COLORS.green }]} />
                      <Text style={styles.loanChipText}>
                        ₹{loan.principal?.toLocaleString()} @ {loan.interest_rate}%
                      </Text>
                      <Text style={styles.loanChipArrow}>›</Text>
                    </TouchableOpacity>
                  ))}
                  {b.loans.length > 3 && (
                    <Text style={styles.moreLoans}>+{b.loans.length - 3} more loans</Text>
                  )}
                </View>
              </View>
            ))
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  headerTitle: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  headerSub: { color: COLORS.muted, fontSize: 13, marginTop: 2 },
  summaryRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginBottom: 14 },
  summaryCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 12, padding: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  summaryValue: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 4 },
  summaryLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '600' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginHorizontal: 16, marginBottom: 14, borderWidth: 1, borderColor: COLORS.cardBorder, gap: 10 },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, color: COLORS.white, fontSize: 14 },
  searchClear: { color: COLORS.muted, fontSize: 16, paddingHorizontal: 4 },
  container: { flex: 1, paddingHorizontal: 16 },
  emptyState: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  emptyDesc: { color: COLORS.muted, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  borrowerCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: COLORS.cardBorder },
  borrowerTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#000', fontWeight: '800', fontSize: 16 },
  borrowerInfo: { flex: 1 },
  borrowerName: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  borrowerPhone: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  badgeCol: { gap: 4, alignItems: 'flex-end' },
  activeBadge: { backgroundColor: COLORS.greenBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  activeBadgeText: { color: COLORS.green, fontSize: 10, fontWeight: '700' },
  closedBadge: { backgroundColor: '#1A1A1A', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  closedBadgeText: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  statsRow: { flexDirection: 'row', backgroundColor: '#0D0D0D', borderRadius: 10, padding: 10, marginBottom: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 4 },
  statValue: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.cardBorder },
  loansPreview: { gap: 6 },
  loanChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0D0D0D', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  loanChipDot: { width: 6, height: 6, borderRadius: 3 },
  loanChipText: { flex: 1, color: COLORS.white, fontSize: 13 },
  loanChipArrow: { color: COLORS.muted, fontSize: 16 },
  moreLoans: { color: COLORS.muted, fontSize: 12, textAlign: 'center', paddingVertical: 4 },
});