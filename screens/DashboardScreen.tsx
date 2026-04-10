import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  SafeAreaView, RefreshControl, TextInput, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import { getCurrentUser } from '../hooks/useCurrentUser';
import UpgradeModal from '../components/UpgradeModal';

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function getDaysSince(dateStr: string) {
  const start = new Date(dateStr);
  const today = new Date();
  return Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

function getStatusChip(loan: any) {
  if (loan.status === 'closed') return { label: 'Closed', color: COLORS.muted, bg: '#1A1A1A' };
  const days = getDaysSince(loan.start_date);
  if (days === 0) return { label: 'Day 1', color: COLORS.gold, bg: COLORS.yellowBg };
  if (days <= 7) return { label: 'Due Soon', color: COLORS.yellow, bg: COLORS.yellowBg };
  if (days > 30) return { label: 'Overdue', color: COLORS.red, bg: COLORS.redBg };
  return { label: `Day ${days}`, color: COLORS.green, bg: COLORS.greenBg };
}

function initials(name: string) {
  return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

// Smart number formatter — shows 9.9M instead of 9,999,999 to avoid overflow
function formatAmount(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${amount.toLocaleString()}`;
}

type FilterType = 'all' | 'active' | 'closed';

export default function DashboardScreen({ navigation }: any) {
  const [loans, setLoans] = useState<any[]>([]);
  const [userName, setUserName] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [showUpgrade, setShowUpgrade] = useState(false);
  const { isPro, loanCount, loansRemaining, canAddLoan, isAtLimit, upgradeToPro, refresh: refreshFreemium } = useFreemium();

  const loadData = async () => {
    const user = await getCurrentUser();
    if (!user) return;
    setUserName(user.name);
    const { data } = await supabase
      .from('loans')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    setLoans(data || []);
    refreshFreemium();
  };

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const handleAddLoan = () => {
    if (!canAddLoan) { setShowUpgrade(true); return; }
    navigation.navigate('AddLoan');
  };

  const handleUpgrade = async () => { await upgradeToPro(); setShowUpgrade(false); };

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const filteredLoans = loans.filter(loan => {
    const matchesFilter = filter === 'all' || loan.status === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      loan.borrower_name?.toLowerCase().includes(q) ||
      loan.phone?.toLowerCase().includes(q) ||
      String(loan.principal)?.includes(q);
    return matchesFilter && matchesSearch;
  });

  const activeLoans = loans.filter(l => l.status !== 'closed');
  const totalLent = activeLoans.reduce((s, l) => s + l.principal, 0);
  const totalMonthly = activeLoans.reduce((s, l) => s + calcMonthly(l), 0);

  return (
    <SafeAreaView style={styles.safe}>
      <UpgradeModal visible={showUpgrade} onClose={() => setShowUpgrade(false)} onUpgrade={handleUpgrade} reason="limit" />

      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.gold} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting()},</Text>
            <Text style={styles.userName} numberOfLines={1}>{userName || 'there'} 👋</Text>
          </View>
          <TouchableOpacity style={[styles.addBtn, isAtLimit && styles.addBtnLocked]} onPress={handleAddLoan}>
            <Text style={styles.addBtnText}>{isAtLimit ? '🔒 Locked' : '+ New Loan'}</Text>
          </TouchableOpacity>
        </View>

        {/* Freemium bar */}
        {!isPro && (
          <TouchableOpacity style={styles.limitBar} onPress={() => setShowUpgrade(true)} activeOpacity={0.8}>
            <View style={styles.limitBarTop}>
              <Text style={styles.limitBarLabel}>
                {isAtLimit ? '🔒 Loan limit reached' : `📊 ${loanCount} / ${FREE_LOAN_LIMIT} free loans used`}
              </Text>
              <Text style={styles.limitBarCta}>Upgrade ›</Text>
            </View>
            <View style={styles.limitBarTrack}>
              <View style={[
                styles.limitBarFill,
                { width: `${Math.min((loanCount / FREE_LOAN_LIMIT) * 100, 100)}%` },
                isAtLimit && styles.limitBarFillFull
              ]} />
            </View>
          </TouchableOpacity>
        )}

        {/* Summary Cards */}
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>TOTAL LENT</Text>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(totalLent)}</Text>
            <Text style={styles.summarySub}>{activeLoans.length} active loan{activeLoans.length !== 1 ? 's' : ''}</Text>
          </View>
          <View style={[styles.summaryCard, styles.summaryCardGold]}>
            <Text style={styles.summaryLabel}>MONTHLY INTEREST</Text>
            <Text style={[styles.summaryValue, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(totalMonthly)}</Text>
            <Text style={styles.summarySub}>Expected this month</Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, phone, amount..."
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

        {/* Filter Tabs */}
        <View style={styles.filterRow}>
          {(['all', 'active', 'closed'] as FilterType[]).map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.filterBtnText, filter === f && styles.filterBtnTextActive]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
                {f === 'all' ? ` (${loans.length})` : f === 'active' ? ` (${activeLoans.length})` : ` (${loans.filter(l => l.status === 'closed').length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Loans */}
        <View style={styles.loansSection}>
          {filteredLoans.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>{search ? '🔍' : '📋'}</Text>
              <Text style={styles.emptyTitle}>{search ? `No results for "${search}"` : 'No loans yet'}</Text>
              <Text style={styles.emptyDesc}>{search ? 'Try a different search term' : 'Tap + New Loan to get started'}</Text>
              {!search && (
                <TouchableOpacity style={styles.emptyBtn} onPress={handleAddLoan}>
                  <Text style={styles.emptyBtnText}>+ Add First Loan</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            filteredLoans.map(loan => {
              const chip = getStatusChip(loan);
              const monthly = calcMonthly(loan);
              return (
                <TouchableOpacity
                  key={loan.id}
                  style={styles.loanCard}
                  onPress={() => navigation.navigate('LoanDetail', { loan })}
                  activeOpacity={0.75}
                >
                  <View style={styles.loanCardTop}>
                    <View style={styles.loanAvatar}>
                      <Text style={styles.loanAvatarText}>{initials(loan.borrower_name)}</Text>
                    </View>
                    <View style={styles.loanInfo}>
                      <Text style={styles.loanName} numberOfLines={1}>{loan.borrower_name}</Text>
                      {loan.phone ? <Text style={styles.loanPhone} numberOfLines={1}>{loan.phone}</Text> : null}
                    </View>
                    <View style={[styles.statusChip, { backgroundColor: chip.bg }]}>
                      <Text style={[styles.statusChipText, { color: chip.color }]}>{chip.label}</Text>
                    </View>
                  </View>
                  <View style={styles.loanCardBottom}>
                    <View style={styles.loanStat}>
                      <Text style={styles.loanStatLabel}>Principal</Text>
                      <Text style={styles.loanStatValue} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(loan.principal)}</Text>
                    </View>
                    <View style={styles.loanStatDivider} />
                    <View style={styles.loanStat}>
                      <Text style={styles.loanStatLabel}>Rate</Text>
                      <Text style={styles.loanStatValue} numberOfLines={1}>{loan.interest_rate}% / {loan.rate_frequency === 'monthly' ? 'mo' : 'yr'}</Text>
                    </View>
                    <View style={styles.loanStatDivider} />
                    <View style={styles.loanStat}>
                      <Text style={styles.loanStatLabel}>Per Month</Text>
                      <Text style={[styles.loanStatValue, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(monthly)}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 16,
  },
  greeting: { color: COLORS.muted, fontSize: 13 },
  userName: { color: COLORS.white, fontSize: 24, fontWeight: '800', maxWidth: 200 },
  addBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14 },
  addBtnLocked: { backgroundColor: '#333' },
  addBtnText: { color: '#000', fontWeight: '800', fontSize: 14 },
  limitBar: { backgroundColor: '#1A1200', borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: COLORS.gold + '40' },
  limitBarTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  limitBarLabel: { color: COLORS.gold, fontSize: 12, fontWeight: '600' },
  limitBarCta: { color: COLORS.gold, fontWeight: '800', fontSize: 12 },
  limitBarTrack: { height: 4, backgroundColor: COLORS.cardBorder, borderRadius: 2, overflow: 'hidden' },
  limitBarFill: { height: '100%', backgroundColor: COLORS.gold, borderRadius: 2 },
  limitBarFillFull: { backgroundColor: COLORS.red },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  summaryCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.cardBorder },
  summaryCardGold: { borderColor: COLORS.gold + '40' },
  summaryLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '600', letterSpacing: 0.6, marginBottom: 8 },
  summaryValue: { color: COLORS.white, fontSize: 22, fontWeight: '800', marginBottom: 6 },
  summarySub: { color: COLORS.muted, fontSize: 11 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, borderWidth: 1, borderColor: COLORS.cardBorder, gap: 10 },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, color: COLORS.white, fontSize: 14 },
  searchClear: { color: COLORS.muted, fontSize: 16, paddingHorizontal: 4 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.cardBorder },
  filterBtnActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  filterBtnText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  filterBtnTextActive: { color: '#000' },
  loansSection: { gap: 10 },
  loanCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.cardBorder },
  loanCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  loanAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  loanAvatarText: { color: COLORS.gold, fontWeight: '800', fontSize: 14 },
  loanInfo: { flex: 1 },
  loanName: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  loanPhone: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  statusChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  statusChipText: { fontSize: 11, fontWeight: '700' },
  loanCardBottom: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0D0D0D', borderRadius: 12, padding: 12 },
  loanStat: { flex: 1, alignItems: 'center' },
  loanStatLabel: { color: COLORS.muted, fontSize: 10, marginBottom: 5 },
  loanStatValue: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  loanStatDivider: { width: 1, height: 28, backgroundColor: COLORS.cardBorder },
  emptyState: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  emptyDesc: { color: COLORS.muted, fontSize: 13, textAlign: 'center' },
  emptyBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 8 },
  emptyBtnText: { color: '#000', fontWeight: '800', fontSize: 15 },
});